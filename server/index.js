/* global process */
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import nodemailer from 'nodemailer';
import {
  PORT,
  JWT_SECRET,
  MONGODB_URI,
  RESEND_API_KEY,
  RESEND_FROM_EMAIL,
  EMAIL_PROVIDER,
  SMTP_HOST,
  SMTP_PORT,
  SMTP_SECURE,
  SMTP_USER,
  SMTP_PASS,
  SMTP_FROM_EMAIL,
  STORAGE_MODE,
} from './config/env.js';
import { getDefaultPricingConfig } from './config/pricing.js';
import { registerPublicRoutes } from './routes/publicRoutes.js';
import { registerNotificationRoutes } from './routes/notificationRoutes.js';
import {
  initStore,
  readStore as dbReadStore,
  writeStore as dbWriteStore,
  getActiveStorageMode,
} from './db/storeService.js';
import { UserModel } from './db/collectionModels.js';

const app = express();
const require = createRequire(import.meta.url);
const { getAllStatesWithDistricts } = require('india-states-districts');
const legacyStorePath = path.join(process.cwd(), 'server', 'data', 'store.json');
const curatedPropertyImages = [
  '/property-images/property-01.jpg',
  '/property-images/property-02.jpg',
  '/property-images/property-03.jpg',
  '/property-images/property-04.jpg',
  '/property-images/property-05.jpg',
  '/property-images/property-06.jpg',
  '/property-images/property-07.jpg',
  '/property-images/property-08.jpg',
  '/property-images/property-09.jpg',
  '/property-images/property-10.jpg',
  '/property-images/property-11.jpg',
  '/property-images/property-12.jpg',
  '/property-images/property-13.jpg',
  '/property-images/property-14.jpg',
  '/property-images/property-15.jpg',
  '/property-images/property-16.jpg',
];
const STATE_DISTRICT_CATALOG = getAllStatesWithDistricts()
  .map((entry) => ({
    state: entry.name,
    districts: Array.isArray(entry.districts) ? entry.districts.filter(Boolean) : [],
  }))
  .filter((entry) => entry.state && entry.districts.length > 0)
  .sort((a, b) => a.state.localeCompare(b.state));
const PROPERTY_TYPE_POOL = ['apartment', 'villa', 'bungalow', 'studio'];
const AMENITY_POOL = [
  'Gym',
  'Parking',
  'Security',
  'Power Backup',
  'Lift',
  'Clubhouse',
  'Garden',
  'CCTV',
  'WiFi',
  'Children Play Area',
  'Jogging Track',
  'Community Hall',
];

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '12mb' }));

function hashValue(value = '') {
  return [...String(value)].reduce((hash, char) => ((hash * 31) + char.charCodeAt(0)) | 0, 0);
}

function pickFromPool(pool, seed, count = 3) {
  const chosen = [];
  for (let i = 0; chosen.length < count && i < pool.length * 2; i++) {
    const item = pool[(seed + i) % pool.length];
    if (!chosen.includes(item)) chosen.push(item);
  }
  return chosen;
}

function isValidImageUrl(url) {
  return typeof url === 'string' && (
    /^https?:\/\/\S+/i.test(url)
    || /^\/property-images\/property-\d{2}\.jpg$/i.test(url)
    || /^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(url)
  );
}

function getMappedImage(property, offset = 0) {
  const key = `${property.title || ''}|${property.city || ''}|${property.locality || ''}|${property.propertyType || ''}|${offset}`;
  const index = Math.abs(hashValue(key)) % curatedPropertyImages.length;
  return curatedPropertyImages[index];
}

function normalizePropertyImages(store) {
  let changed = false;
  const usedImages = new Set();

  store.properties = store.properties.map((property, index) => {
    let nextImage = property.image;
    if (!isValidImageUrl(nextImage)) {
      nextImage = getMappedImage(property, index);
    }
    if (usedImages.has(nextImage)) {
      nextImage = getMappedImage(property, index + 17);
    }
    usedImages.add(nextImage);
    if (nextImage !== property.image) {
      changed = true;
      return { ...property, image: nextImage, updatedAt: new Date().toISOString() };
    }
    return property;
  });

  return changed;
}

function hydrateStore(store) {
  if (!store || typeof store !== 'object' || Array.isArray(store)) {
    store = {};
  }
  const asObjects = (list) => (Array.isArray(list) ? list.filter((item) => item && typeof item === 'object' && !Array.isArray(item)) : []);
  store.users = asObjects(store.users);
  store.properties = (Array.isArray(store.properties) ? store.properties : [])
    .filter((property) => property && typeof property === 'object' && !Array.isArray(property));
  store.favorites = asObjects(store.favorites);
  store.activities = asObjects(store.activities);
  store.notifications = asObjects(store.notifications);
  store.contacts = asObjects(store.contacts);
  store.requests = asObjects(store.requests);
  store.subscriptionRequests = asObjects(store.subscriptionRequests);

  normalizeContactEntries(store);
  normalizeUserSubscriptions(store);
  ensurePricingConfig(store);
  ensureCatalogDepth(store);
  ensureNationalCoverage(store);
  if (normalizePropertyImages(store)) {
    dbWriteStore(store);
  }
}

function readStore() {
  const rawStore = dbReadStore();
  const store = rawStore && typeof rawStore === 'object' && !Array.isArray(rawStore) ? rawStore : {};
  hydrateStore(store);
  return store;
}

function writeStore(store) {
  dbWriteStore(store);
}

function normalizeUserSubscriptions(store) {
  let changed = false;
  store.users = store.users.map((user) => {
    const normalized = {
      ...user,
      subscription: {
        plan: user.subscription?.plan || 'starter',
        status: user.subscription?.status || 'active',
        activatedAt: user.subscription?.activatedAt || user.createdAt || new Date().toISOString(),
      },
    };
    if (
      normalized.subscription.plan !== user.subscription?.plan
      || normalized.subscription.status !== user.subscription?.status
      || normalized.subscription.activatedAt !== user.subscription?.activatedAt
    ) {
      changed = true;
    }
    return normalized;
  });
  if (changed) writeStore(store);
}

function ensurePricingConfig(store) {
  if (!store.pricing || !Array.isArray(store.pricing.plans) || store.pricing.plans.length === 0) {
    store.pricing = getDefaultPricingConfig();
    writeStore(store);
  }
}

function normalizeContactEntries(store) {
  let changed = false;
  store.contacts = store.contacts.map((entry) => {
    const normalized = {
      ...entry,
      type: entry.type || 'enquiry',
      status: entry.status || 'new',
      priority: entry.priority || 'normal',
      source: entry.source || 'contact_form',
      adminNote: entry.adminNote || '',
      updatedAt: entry.updatedAt || entry.createdAt || new Date().toISOString(),
      resolvedAt: entry.resolvedAt || null,
      assignedTo: entry.assignedTo || null,
      selectedPlan: entry.selectedPlan || '',
      billingCycle: entry.billingCycle || '',
    };
    if (
      normalized.type !== entry.type
      || normalized.status !== entry.status
      || normalized.priority !== entry.priority
      || normalized.source !== entry.source
      || normalized.adminNote !== entry.adminNote
      || normalized.updatedAt !== entry.updatedAt
      || normalized.resolvedAt !== entry.resolvedAt
      || normalized.assignedTo !== entry.assignedTo
      || normalized.selectedPlan !== entry.selectedPlan
      || normalized.billingCycle !== entry.billingCycle
    ) {
      changed = true;
    }
    return normalized;
  });

  if (Array.isArray(store.requests) && store.requests.length > 0) {
    const contactIds = new Set(store.contacts.map((item) => item.id));
    for (const request of store.requests) {
      if (request && request.id && !contactIds.has(request.id)) {
        store.contacts.push({
          ...request,
          type: request.type || 'request',
          status: request.status || 'new',
          priority: request.priority || 'normal',
          source: request.source || 'service_request',
          adminNote: request.adminNote || '',
          updatedAt: request.updatedAt || request.createdAt || new Date().toISOString(),
          resolvedAt: request.resolvedAt || null,
          assignedTo: request.assignedTo || null,
        });
        changed = true;
      }
    }
    store.requests = [];
  }

  if (changed) {
    writeStore(store);
  }
}

function seedStore() {
  const adminId = uuidv4();
  const sellerId = uuidv4();
  const buyerId = uuidv4();
  const now = new Date().toISOString();

  const store = {
    users: [
      {
        id: adminId,
        name: 'Admin User',
        email: 'admin@sdrealestate.com',
        passwordHash: bcrypt.hashSync('admin123', 10),
        role: 'admin',
        phone: '9999999999',
        subscription: {
          plan: 'enterprise',
          status: 'active',
          activatedAt: now,
        },
        createdAt: now,
      },
      {
        id: sellerId,
        name: 'Priya Mehta',
        email: 'seller@sdrealestate.com',
        passwordHash: bcrypt.hashSync('seller123', 10),
        role: 'seller',
        phone: '8888888888',
        subscription: {
          plan: 'starter',
          status: 'active',
          activatedAt: now,
        },
        createdAt: now,
      },
      {
        id: buyerId,
        name: 'Rahul Sharma',
        email: 'buyer@sdrealestate.com',
        passwordHash: bcrypt.hashSync('buyer123', 10),
        role: 'buyer',
        phone: '7777777777',
        subscription: {
          plan: 'starter',
          status: 'active',
          activatedAt: now,
        },
        createdAt: now,
      },
    ],
    properties: buildSampleProperties(sellerId, now),
    favorites: [],
    activities: [],
    notifications: [],
    contacts: [],
    subscriptionRequests: [],
    pricing: getDefaultPricingConfig(),
  };

  return store;
}

function buildSampleProperties(sellerId, now) {
  const base = [
    ['Skyline Residency 3BHK', 'Mumbai', 'Maharashtra', 'Andheri East', 24000000, 'sale', 'apartment', 3, 3, 1450, 58, ['Gym', 'Parking', 'Security']],
    ['Palm Grove Villa 4BHK', 'Bengaluru', 'Karnataka', 'Whitefield', 31000000, 'sale', 'villa', 4, 4, 2650, 76, ['Clubhouse', 'Garden', 'Power Backup']],
    ['Harbor View 2BHK', 'Navi Mumbai', 'Maharashtra', 'Nerul', 19000000, 'sale', 'apartment', 2, 2, 1180, 39, ['Lift', 'CCTV', 'Parking']],
    ['Cityline Budget 1BHK', 'Mumbai', 'Maharashtra', 'Ghatkopar', 42000, 'rent', 'apartment', 1, 1, 640, 91, ['Lift', 'Water Supply']],
    ['Lakefront Heights 3BHK', 'Pune', 'Maharashtra', 'Kharadi', 16500000, 'sale', 'apartment', 3, 3, 1320, 44, ['Gym', 'Pool', 'Security']],
    ['Green Vista Rowhouse', 'Pune', 'Maharashtra', 'Wakad', 21500000, 'sale', 'bungalow', 3, 3, 1920, 34, ['Garden', 'Parking', 'Clubhouse']],
    ['Metro Nest Studio', 'Bengaluru', 'Karnataka', 'Indiranagar', 36000, 'rent', 'studio', 1, 1, 520, 63, ['WiFi', 'Security', 'Power Backup']],
    ['Cedar Residency 2BHK', 'Hyderabad', 'Telangana', 'Gachibowli', 9800000, 'sale', 'apartment', 2, 2, 1090, 52, ['Gym', 'Parking', 'Lift']],
    ['Sunrise Elite 4BHK', 'Hyderabad', 'Telangana', 'Kokapet', 28500000, 'sale', 'villa', 4, 4, 2840, 41, ['Pool', 'Garden', 'Smart Home']],
    ['Coral Bay 2BHK', 'Chennai', 'Tamil Nadu', 'OMR', 7800000, 'sale', 'apartment', 2, 2, 1035, 38, ['Lift', 'Power Backup', 'CCTV']],
    ['Urban Loft 1BHK', 'Chennai', 'Tamil Nadu', 'Velachery', 29000, 'rent', 'apartment', 1, 1, 610, 56, ['Parking', 'Security', 'Water Supply']],
    ['Maple Crown 3BHK', 'Noida', 'Uttar Pradesh', 'Sector 150', 14900000, 'sale', 'apartment', 3, 3, 1510, 49, ['Gym', 'Jogging Track', 'Clubhouse']],
    ['Riverview Premium 3BHK', 'Gurugram', 'Haryana', 'Golf Course Ext', 26500000, 'sale', 'apartment', 3, 3, 1680, 47, ['Pool', 'Concierge', 'Security']],
    ['Nova Rent 2BHK', 'Noida', 'Uttar Pradesh', 'Sector 76', 33000, 'rent', 'apartment', 2, 2, 920, 62, ['Lift', 'Parking', 'Security']],
    ['Signature Greens 3BHK', 'Ahmedabad', 'Gujarat', 'SG Highway', 12800000, 'sale', 'apartment', 3, 3, 1460, 36, ['Gym', 'Garden', 'Parking']],
    ['Aster Riverside 2BHK', 'Kolkata', 'West Bengal', 'New Town', 8600000, 'sale', 'apartment', 2, 2, 1115, 33, ['Lift', 'CCTV', 'Power Backup']],
    ['Marina Crest 3BHK', 'Chennai', 'Tamil Nadu', 'ECR', 17400000, 'sale', 'apartment', 3, 3, 1580, 45, ['Pool', 'Sea View Deck', 'Security']],
    ['Capital Prime 4BHK', 'Lucknow', 'Uttar Pradesh', 'Gomti Nagar', 19600000, 'sale', 'villa', 4, 4, 2390, 29, ['Clubhouse', 'Garden', 'Smart Access']],
    ['Orbit Worklive Studio', 'Pune', 'Maharashtra', 'Baner', 32500, 'rent', 'studio', 1, 1, 545, 54, ['WiFi', 'Housekeeping', 'Security']],
    ['Blue Valley 2BHK', 'Jaipur', 'Rajasthan', 'Jagatpura', 6900000, 'sale', 'apartment', 2, 2, 980, 28, ['Lift', 'Parking', 'Children Play Area']],
    ['Zen Courtyard 3BHK', 'Kochi', 'Kerala', 'Kakkanad', 11200000, 'sale', 'apartment', 3, 2, 1370, 31, ['Gym', 'Pool', 'Power Backup']],
    ['Hillview Duplex 4BHK', 'Dehradun', 'Uttarakhand', 'Rajpur Road', 20500000, 'sale', 'bungalow', 4, 4, 2560, 24, ['Garden', 'Parking', 'Terrace Deck']],
    ['Metroline 1BHK', 'Delhi', 'Delhi', 'Dwarka', 37000, 'rent', 'apartment', 1, 1, 625, 67, ['Lift', 'Metro Access', 'Security']],
    ['Windmere 2BHK', 'Indore', 'Madhya Pradesh', 'Vijay Nagar', 7600000, 'sale', 'apartment', 2, 2, 1010, 35, ['Parking', 'Gym', 'CCTV']],
    ['Riverstone 3BHK', 'Surat', 'Gujarat', 'Vesu', 11800000, 'sale', 'apartment', 3, 3, 1435, 32, ['Clubhouse', 'Pool', 'Jogging Track']],
    ['Grand Arcadia 5BHK', 'Bengaluru', 'Karnataka', 'Sarjapur Road', 45500000, 'sale', 'villa', 5, 5, 3890, 51, ['Private Lawn', 'Home Automation', 'Security']],
    ['Downtown Rent 2BHK', 'Hyderabad', 'Telangana', 'Madhapur', 46000, 'rent', 'apartment', 2, 2, 960, 64, ['Lift', 'Power Backup', 'Parking']],
    ['Aqua Edge 3BHK', 'Visakhapatnam', 'Andhra Pradesh', 'MVP Colony', 9800000, 'sale', 'apartment', 3, 2, 1290, 26, ['Sea Breeze Balcony', 'Gym', 'Security']],
    ['The Crestline 4BHK', 'Mohali', 'Punjab', 'Airport Road', 22200000, 'sale', 'villa', 4, 4, 2710, 30, ['Clubhouse', 'Garden', 'Smart Locks']],
  ];

  return base.map((item, index) => ({
    id: uuidv4(),
    title: item[0],
    description: `${item[0]} in ${item[3]} with premium connectivity and curated amenities.`,
    city: item[1],
    state: item[2],
    locality: item[3],
    address: `${item[3]}, ${item[1]}`,
    price: item[4],
    listingType: item[5],
    propertyType: item[6],
    bedrooms: item[7],
    bathrooms: item[8],
    areaSqft: item[9],
    image: getMappedImage({
      title: item[0],
      city: item[1],
      locality: item[3],
      propertyType: item[6],
    }, index),
    amenities: item[11],
    sellerId,
    status: 'active',
    views: item[10],
    createdAt: now,
    updatedAt: now,
  }));
}

function ensureCatalogDepth(store) {
  if (store.properties.length >= 24) return;
  const seller = store.users.find((user) => user.role === 'seller') || store.users[0];
  if (!seller) return;
  const additions = buildSampleProperties(seller.id, new Date().toISOString());
  const titles = new Set(store.properties.map((property) => property.title));
  const toAdd = additions.filter((property) => !titles.has(property.title));
  if (toAdd.length > 0) {
    store.properties.push(...toAdd);
    writeStore(store);
  }
}

function buildNationalCoverageProperties(sellerId, now) {
  const items = [];
  let cursor = 0;

  for (const entry of STATE_DISTRICT_CATALOG) {
    for (const district of entry.districts) {
      for (let variant = 0; variant < 2; variant += 1) {
        const key = `${entry.state}|${district}|${cursor}|${variant}`;
        const seed = Math.abs(hashValue(key));
        const listingType = variant === 0 ? 'sale' : 'rent';
        const propertyType = PROPERTY_TYPE_POOL[(seed + variant) % PROPERTY_TYPE_POOL.length];
        const bedrooms = propertyType === 'studio' ? 1 : 2 + (seed % 3);
        const bathrooms = Math.max(1, bedrooms - (seed % 2 === 0 ? 0 : 1));
        const areaSqft = propertyType === 'studio' ? 480 + (seed % 160) : 900 + (bedrooms * 230) + (seed % 260);
        const basePrice = listingType === 'rent' ? 18000 + (seed % 45000) : 4200000 + (seed % 32000000);
        const titlePrefix = ['Skyline', 'Urban', 'Signature', 'Green', 'Prime'][seed % 5];
        const titleType = propertyType === 'studio' ? 'Studio' : `${bedrooms}BHK`;
        const title = `${titlePrefix} ${district} ${titleType} ${listingType === 'rent' ? 'Rent' : 'Residences'}`;
        const locality = `${district} ${variant === 0 ? 'Central' : 'West'}`;
        const amenities = pickFromPool(AMENITY_POOL, seed, 3 + (seed % 2));

        items.push({
          id: uuidv4(),
          title,
          description: `${title} in ${district}, ${entry.state} with smart connectivity and curated amenities.`,
          city: district,
          district,
          state: entry.state,
          locality,
          address: `${locality}, ${district}, ${entry.state}`,
          price: basePrice,
          listingType,
          propertyType,
          bedrooms,
          bathrooms,
          areaSqft,
          image: getMappedImage({
            title,
            city: district,
            locality,
            propertyType,
          }, cursor),
          amenities,
          sellerId,
          status: 'active',
          views: 12 + (seed % 140),
          createdAt: now,
          updatedAt: now,
        });
        cursor += 1;
      }
    }
  }
  return items;
}

function ensureNationalCoverage(store) {
  const seller = store.users.find((user) => user.role === 'seller') || store.users[0];
  if (!seller) return;

  const now = new Date().toISOString();
  const generated = buildNationalCoverageProperties(seller.id, now);
  const existingCoverage = new Set(
    store.properties.map((property) => (
      `${property.state || ''}|${property.district || property.city || ''}|${property.listingType || ''}|${property.propertyType || ''}`.toLowerCase()
    )),
  );
  const toAdd = generated.filter((property) => (
    !existingCoverage.has(`${property.state}|${property.district}|${property.listingType}|${property.propertyType}`.toLowerCase())
  ));

  if (toAdd.length > 0) {
    store.properties.push(...toAdd);
    writeStore(store);
  }
}

function createToken(user) {
  return jwt.sign({ id: user.id, role: user.role, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
}

function sanitizeUser(user) {
  const { passwordHash, resetPassword, ...safeUser } = user;
  void passwordHash;
  void resetPassword;
  return safeUser;
}

function hashResetCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

function validateEmailConfig() {
  const warnings = [];
  const wantsResend = EMAIL_PROVIDER === 'resend' || EMAIL_PROVIDER === 'auto';
  const wantsSmtp = EMAIL_PROVIDER === 'smtp' || EMAIL_PROVIDER === 'auto';

  if (!['auto', 'resend', 'smtp'].includes(EMAIL_PROVIDER)) {
    warnings.push('EMAIL_PROVIDER should be one of: auto, resend, smtp.');
  }

  if (wantsResend) {
    if (!RESEND_API_KEY) {
      warnings.push('RESEND_API_KEY is missing.');
    } else if (!/^re_[a-zA-Z0-9]+/.test(RESEND_API_KEY)) {
      warnings.push('RESEND_API_KEY looks invalid (expected to start with "re_").');
    }

    if (!RESEND_FROM_EMAIL) {
      warnings.push('RESEND_FROM_EMAIL is missing.');
    } else if (!/^[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+$/.test(RESEND_FROM_EMAIL)
      && !/^.+<[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+>$/.test(RESEND_FROM_EMAIL)) {
      warnings.push('RESEND_FROM_EMAIL format looks invalid. Use "no-reply@domain.com" or "Name <no-reply@domain.com>".');
    }
  }

  if (wantsSmtp) {
    if (!SMTP_HOST) warnings.push('SMTP_HOST is missing.');
    if (!SMTP_PORT || Number.isNaN(SMTP_PORT)) warnings.push('SMTP_PORT is missing or invalid.');
    if (!SMTP_USER) warnings.push('SMTP_USER is missing.');
    if (!SMTP_PASS) warnings.push('SMTP_PASS is missing.');
    if (!SMTP_FROM_EMAIL) warnings.push('SMTP_FROM_EMAIL is missing.');
  }

  if (EMAIL_PROVIDER === 'auto' && !RESEND_API_KEY && !SMTP_HOST) {
    warnings.push('No email provider configured. Set Resend or SMTP environment variables.');
  }

  return warnings;
}

function canUseResend() {
  return Boolean(
    RESEND_API_KEY
    && /^re_[a-zA-Z0-9]+/.test(RESEND_API_KEY)
    && RESEND_FROM_EMAIL,
  );
}

function canUseSmtp() {
  return Boolean(SMTP_HOST && SMTP_PORT && SMTP_USER && SMTP_PASS && SMTP_FROM_EMAIL);
}

async function sendEmailWithResend({ to, subject, html }) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: RESEND_FROM_EMAIL,
      to: [to],
      subject,
      html,
    }),
  });

  if (!response.ok) {
    const payload = await response.text().catch(() => '');
    throw new Error(payload || 'Resend provider request failed');
  }
}

async function sendEmailWithSmtp({ to, subject, html }) {
  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_SECURE,
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
  });

  await transporter.sendMail({
    from: SMTP_FROM_EMAIL,
    to,
    subject,
    html,
  });
}

async function sendEmailMessage({ to, subject, html }) {
  if (!to || !subject || !html) {
    throw new Error('Missing to/subject/html for email send');
  }

  const provider = EMAIL_PROVIDER;
  const resendReady = canUseResend();
  const smtpReady = canUseSmtp();

  if (provider === 'resend') {
    if (!resendReady) throw new Error('EMAIL_PROVIDER=resend but Resend env is invalid.');
    await sendEmailWithResend({ to, subject, html });
    return;
  }

  if (provider === 'smtp') {
    if (!smtpReady) throw new Error('EMAIL_PROVIDER=smtp but SMTP env is invalid.');
    await sendEmailWithSmtp({ to, subject, html });
    return;
  }

  if (resendReady) {
    try {
      await sendEmailWithResend({ to, subject, html });
      return;
    } catch (err) {
      if (!smtpReady) throw err;
    }
  }
  if (smtpReady) {
    await sendEmailWithSmtp({ to, subject, html });
    return;
  }
  throw new Error('No valid email provider config found (Resend/SMTP).');
}

function buildProfessionalEmailTemplate({
  recipientName,
  title,
  message,
  ctaLabel,
  ctaUrl,
}) {
  const safeName = recipientName || 'User';
  const safeTitle = title || 'Update from S&D Real Estate';
  const safeMessage = String(message || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p style="margin:0 0 12px;color:#1f2937;font-size:15px;line-height:1.6">${line}</p>`)
    .join('');
  const ctaBlock = ctaLabel && ctaUrl
    ? `<a href="${ctaUrl}" style="display:inline-block;padding:10px 16px;background:#0f766e;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600">${ctaLabel}</a>`
    : '';
  return `
    <div style="background:#f3f4f6;padding:24px 12px;font-family:Segoe UI,Arial,sans-serif">
      <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden">
        <div style="padding:20px 22px;background:linear-gradient(135deg,#0f172a,#0f766e);color:#ffffff">
          <h2 style="margin:0;font-size:22px;line-height:1.25">${safeTitle}</h2>
          <p style="margin:8px 0 0;font-size:13px;opacity:.9">S&amp;D Real Estate</p>
        </div>
        <div style="padding:22px">
          <p style="margin:0 0 14px;color:#111827;font-size:15px">Hello ${safeName},</p>
          ${safeMessage}
          ${ctaBlock ? `<div style="margin:16px 0 6px">${ctaBlock}</div>` : ''}
          <p style="margin:18px 0 0;color:#4b5563;font-size:13px">Regards,<br/>S&amp;D Real Estate Team</p>
        </div>
      </div>
    </div>
  `;
}

async function sendResetCodeEmail({ to, name, resetCode }) {
  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#111">
      <h2 style="margin:0 0 12px">Password Reset Request</h2>
      <p>Hello ${name || 'User'},</p>
      <p>Your password reset code is:</p>
      <p style="font-size:24px;font-weight:700;letter-spacing:2px;margin:8px 0 14px">${resetCode}</p>
      <p>This code expires in 15 minutes.</p>
      <p>If you did not request this, you can ignore this email.</p>
      <p style="margin-top:18px">S&amp;D Real Estate</p>
    </div>
  `;
  await sendEmailMessage({
    to,
    subject: 'S&D Real Estate - Password Reset Code',
    html,
  });
}

function authRequired(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) {
    return res.status(401).json({ message: 'Authentication required' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const store = readStore();
    const user = store.users.find((entry) => entry.id === decoded.id);
    if (!user) {
      return res.status(401).json({ message: 'User no longer exists. Please login again.' });
    }
    req.user = { id: user.id, role: user.role, email: user.email };
    next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Insufficient permissions' });
    }
    next();
  };
}

function trackActivity(store, userId, type, propertyId = null, meta = null) {
  store.activities.push({
    id: uuidv4(),
    userId,
    propertyId,
    type,
    meta,
    createdAt: new Date().toISOString(),
  });
}

function createNotification(store, {
  userId,
  type = 'info',
  title,
  message,
  meta = null,
}) {
  if (!userId || !title || !message) return;
  store.notifications.push({
    id: uuidv4(),
    userId,
    type,
    title: String(title).slice(0, 80),
    message: String(message).slice(0, 240),
    meta,
    isRead: false,
    createdAt: new Date().toISOString(),
    readAt: null,
  });
}

function notifyAdmins(store, payload) {
  const adminIds = store.users.filter((user) => user.role === 'admin').map((user) => user.id);
  for (const adminId of adminIds) {
    createNotification(store, { ...payload, userId: adminId });
  }
}

function filterProperties(properties, query) {
  const safeProperties = Array.isArray(properties) ? properties : [];
  try {
    const {
      search,
      city,
      state,
      district,
      listingType,
      propertyType,
      minPrice,
      maxPrice,
      minArea,
      maxArea,
      bedrooms,
      sort = 'latest',
    } = query || {};

    let result = safeProperties.filter((p) => p && typeof p === 'object' && p.status === 'active');

    const searchText = typeof search === 'string' ? search.trim().toLowerCase() : '';
    const cityText = typeof city === 'string' ? city.trim().toLowerCase() : '';
    const stateText = typeof state === 'string' ? state.trim().toLowerCase() : '';
    const districtText = typeof district === 'string' ? district.trim().toLowerCase() : '';
    const listingTypeText = typeof listingType === 'string' ? listingType.trim().toLowerCase() : '';
    const propertyTypeText = typeof propertyType === 'string' ? propertyType.trim().toLowerCase() : '';
    const minPriceNum = Number(minPrice);
    const maxPriceNum = Number(maxPrice);
    const minAreaNum = Number(minArea);
    const maxAreaNum = Number(maxArea);
    const bedroomsNum = Number(bedrooms);

    if (searchText) {
      const needle = searchText;
      result = result.filter((p) => [p.title, p.description, p.city, p.state, p.district, p.locality, p.address].some((v) => String(v || '').toLowerCase().includes(needle)));
    }
    if (cityText) {
      result = result.filter((p) => String(p.city || '').toLowerCase() === cityText);
    }
    if (stateText) {
      result = result.filter((p) => String(p.state || '').toLowerCase() === stateText);
    }
    if (districtText) {
      result = result.filter((p) => String(p.district || p.city || '').toLowerCase() === districtText);
    }
    if (listingTypeText) {
      result = result.filter((p) => String(p.listingType || '').toLowerCase() === listingTypeText);
    }
    if (propertyTypeText) {
      result = result.filter((p) => String(p.propertyType || '').toLowerCase() === propertyTypeText);
    }
    if (Number.isFinite(minPriceNum) && minPriceNum > 0) {
      result = result.filter((p) => Number(p.price || 0) >= minPriceNum);
    }
    if (Number.isFinite(maxPriceNum) && maxPriceNum > 0) {
      result = result.filter((p) => Number(p.price || 0) <= maxPriceNum);
    }
    if (Number.isFinite(minAreaNum) && minAreaNum > 0) {
      result = result.filter((p) => Number(p.areaSqft || 0) >= minAreaNum);
    }
    if (Number.isFinite(maxAreaNum) && maxAreaNum > 0) {
      result = result.filter((p) => Number(p.areaSqft || 0) <= maxAreaNum);
    }
    if (Number.isFinite(bedroomsNum) && bedroomsNum > 0) {
      result = result.filter((p) => Number(p.bedrooms || 0) >= bedroomsNum);
    }

    if (sort === 'priceAsc') result.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    if (sort === 'priceDesc') result.sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    if (sort === 'views') result.sort((a, b) => Number(b.views || 0) - Number(a.views || 0));
    if (sort === 'latest') result.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    if (sort === 'titleAsc') result.sort((a, b) => String(a?.title || '').localeCompare(String(b?.title || '')));
    if (sort === 'titleDesc') result.sort((a, b) => String(b?.title || '').localeCompare(String(a?.title || '')));

    return result;
  } catch (error) {
    console.error('filterProperties failed:', error?.message || error);
    return safeProperties.filter((p) => p && typeof p === 'object' && p.status === 'active');
  }
}

function parseBudgetValue(raw = '') {
  const text = String(raw || '').trim().toLowerCase();
  if (!text) return null;
  const match = text.match(/(\d+(?:\.\d+)?)(?:\s*)(cr|crore|l|lac|lakh|k|thousand)?/i);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return null;
  const unit = String(match[2] || '').toLowerCase();
  if (unit === 'cr' || unit === 'crore') return Math.round(value * 10000000);
  if (unit === 'l' || unit === 'lac' || unit === 'lakh') return Math.round(value * 100000);
  if (unit === 'k' || unit === 'thousand') return Math.round(value * 1000);
  return Math.round(value);
}

function deriveChatSearchQuery(message, incomingFilters, properties) {
  const text = String(message || '').toLowerCase();
  const filters = incomingFilters && typeof incomingFilters === 'object' ? incomingFilters : {};
  const safeText = (value) => (typeof value === 'string' ? value.trim() : '');
  const safeNumber = (value) => {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : '';
  };
  const states = [...new Set(properties.map((property) => String(property.state || '').trim()).filter(Boolean))];
  const districts = [...new Set(properties.map((property) => String(property.district || property.city || '').trim()).filter(Boolean))];
  const state = safeText(filters.state)
    || states.find((entry) => text.includes(entry.toLowerCase()))
    || '';
  const district = safeText(filters.district)
    || districts.find((entry) => text.includes(entry.toLowerCase()))
    || '';

  let listingType = safeText(filters.listingType);
  if (!listingType) {
    if (/\b(rent|rental|lease)\b/i.test(text)) listingType = 'rent';
    if (/\b(buy|sale|purchase|own)\b/i.test(text)) listingType = 'sale';
  }

  let propertyType = safeText(filters.propertyType);
  if (!propertyType) {
    if (/\b(villa)\b/i.test(text)) propertyType = 'villa';
    if (/\b(apartment|flat)\b/i.test(text)) propertyType = 'apartment';
    if (/\b(bungalow)\b/i.test(text)) propertyType = 'bungalow';
    if (/\b(studio)\b/i.test(text)) propertyType = 'studio';
  }

  const bedMatch = text.match(/(\d+)\s*(bhk|bed|beds|bedroom|bedrooms)/i);
  const bedrooms = safeNumber(filters.bedrooms) || (bedMatch ? Number(bedMatch[1]) : '');

  const budgetBetween = text.match(/(?:budget|between|range)\s*(?:of|from)?\s*([0-9.,]+\s*(?:cr|crore|l|lac|lakh|k|thousand)?)\s*(?:to|-)\s*([0-9.,]+\s*(?:cr|crore|l|lac|lakh|k|thousand)?)/i);
  const budgetUpto = text.match(/(?:under|upto|up to|max(?:imum)?|below|less than)\s*([0-9.,]+\s*(?:cr|crore|l|lac|lakh|k|thousand)?)/i);
  const budgetMin = text.match(/(?:above|more than|min(?:imum)?|over)\s*([0-9.,]+\s*(?:cr|crore|l|lac|lakh|k|thousand)?)/i);

  let minPrice = safeNumber(filters.minPrice);
  let maxPrice = safeNumber(filters.maxPrice);
  if (!minPrice && !maxPrice && budgetBetween) {
    minPrice = parseBudgetValue(budgetBetween[1]) || '';
    maxPrice = parseBudgetValue(budgetBetween[2]) || '';
  } else {
    if (!maxPrice && budgetUpto) maxPrice = parseBudgetValue(budgetUpto[1]) || '';
    if (!minPrice && budgetMin) minPrice = parseBudgetValue(budgetMin[1]) || '';
  }

  return {
    search: '',
    city: safeText(filters.city),
    state,
    district,
    listingType,
    propertyType,
    minPrice,
    maxPrice,
    bedrooms,
    sort: 'views',
  };
}

function scoreChatRecommendations(candidates, query) {
  const minPrice = Number(query.minPrice || 0);
  const maxPrice = Number(query.maxPrice || 0);
  const targetPrice = minPrice && maxPrice ? (minPrice + maxPrice) / 2 : (maxPrice || minPrice || 0);

  return [...candidates]
    .map((property) => {
      let score = Number(property.views || 0) * 0.12;
      if (query.listingType && property.listingType === query.listingType) score += 16;
      if (query.propertyType && property.propertyType === query.propertyType) score += 12;
      if (query.bedrooms && Number(property.bedrooms || 0) >= Number(query.bedrooms)) score += 10;
      if (query.state && String(property.state || '').toLowerCase() === String(query.state).toLowerCase()) score += 10;
      if (query.district && String(property.district || property.city || '').toLowerCase() === String(query.district).toLowerCase()) score += 14;
      if (targetPrice) {
        const gap = Math.abs(Number(property.price || 0) - targetPrice);
        const closeness = Math.max(0, 15 - (gap / Math.max(targetPrice, 1)) * 15);
        score += closeness;
      }
      return { property, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.property);
}

function buildChatReplyText(query, totalMatches, picked) {
  if (totalMatches === 0) {
    return 'I could not find exact matches right now. Try widening budget or removing one filter, and I will suggest the best available options.';
  }
  const parts = [];
  if (query.listingType) parts.push(query.listingType === 'rent' ? 'rent' : 'sale');
  if (query.propertyType) parts.push(query.propertyType);
  if (query.bedrooms) parts.push(`${query.bedrooms}+ BHK`);
  if (query.district) parts.push(query.district);
  else if (query.state) parts.push(query.state);
  const headline = parts.length ? `Top ${Math.min(5, picked.length)} recommendations for ${parts.join(', ')}` : `Top ${Math.min(5, picked.length)} recommendations`;
  return `${headline}. I found ${totalMatches} matching properties from our live inventory.`;
}

function findInvalidChatFilterFields(filters) {
  if (!filters || typeof filters !== 'object') return [];
  const invalid = [];

  const textFields = ['city', 'state', 'district', 'listingType', 'propertyType'];
  for (const field of textFields) {
    if (filters[field] !== undefined && filters[field] !== null && typeof filters[field] !== 'string') {
      invalid.push(field);
    }
  }

  const numberFields = ['minPrice', 'maxPrice', 'bedrooms'];
  for (const field of numberFields) {
    if (filters[field] !== undefined && filters[field] !== null && filters[field] !== '') {
      const value = Number(filters[field]);
      if (!Number.isFinite(value)) invalid.push(field);
    }
  }

  return [...new Set(invalid)];
}

function buildRecommendations(store, userId) {
  const favorites = store.favorites.filter((f) => f.userId === userId);
  const favoriteProps = favorites
    .map((f) => store.properties.find((p) => p.id === f.propertyId))
    .filter(Boolean);
  const views = store.activities.filter((a) => a.userId === userId && a.type === 'view');
  const viewedProps = views
    .map((v) => store.properties.find((p) => p.id === v.propertyId))
    .filter(Boolean);
  const searches = store.activities.filter((a) => a.userId === userId && a.type === 'search' && a.meta);

  const preferredCities = new Set([...favoriteProps, ...viewedProps].map((p) => p.city));
  const preferredTypes = new Set([...favoriteProps, ...viewedProps].map((p) => p.propertyType));
  const avgBudgetSource = [...favoriteProps, ...viewedProps].map((p) => p.price);
  const avgBudget = avgBudgetSource.length
    ? avgBudgetSource.reduce((sum, p) => sum + p, 0) / avgBudgetSource.length
    : null;

  const searchTerms = searches.map((s) => String(s.meta.search || '').toLowerCase()).filter(Boolean);

  const recommendations = store.properties
    .filter((p) => p.status === 'active')
    .map((property) => {
      let score = property.views * 0.1;
      const reasons = [];

      if (preferredCities.has(property.city)) {
        score += 4;
        reasons.push('Matches your preferred city');
      }
      if (preferredTypes.has(property.propertyType)) {
        score += 3;
        reasons.push('Matches your preferred property type');
      }
      if (avgBudget) {
        const distance = Math.abs(property.price - avgBudget) / Math.max(avgBudget, 1);
        score += Math.max(0, 4 - distance * 4);
        if (distance < 0.2) reasons.push('Within your likely budget range');
      }
      if (searchTerms.some((term) => term && `${property.title} ${property.locality} ${property.city}`.toLowerCase().includes(term))) {
        score += 2;
        reasons.push('Related to your recent searches');
      }
      if (property.views > 70) {
        score += 1.5;
        reasons.push('Popular among active buyers');
      }

      return { property, score, reasons: reasons.length ? reasons : ['Recommended from active market trends'] };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((item) => ({ ...item.property, recommendationReason: item.reasons[0], score: Number(item.score.toFixed(2)) }));

  return recommendations;
}

registerPublicRoutes(app, {
  readStore,
  writeStore,
  getDefaultPricingConfig,
  uuidv4,
  notifyAdmins,
});

app.post('/api/requests', authRequired, (req, res) => {
  const { purpose, message, priority } = req.body || {};
  if (!message) return res.status(400).json({ message: 'message is required' });

  const store = readStore();
  const requester = store.users.find((user) => user.id === req.user.id);
  if (!requester) return res.status(404).json({ message: 'User not found' });

  const now = new Date().toISOString();
  const entry = {
    id: uuidv4(),
    name: requester.name,
    email: requester.email,
    phone: requester.phone || '',
    purpose: purpose || 'Service Request',
    type: 'request',
    status: 'new',
    priority: ['low', 'normal', 'high', 'urgent'].includes(priority) ? priority : 'normal',
    source: 'user_request',
    adminNote: '',
    assignedTo: null,
    message,
    createdAt: now,
    updatedAt: now,
    resolvedAt: null,
    requestedBy: req.user.id,
    selectedPlan: '',
    billingCycle: '',
  };

  store.contacts.push(entry);
  notifyAdmins(store, {
    type: 'request',
    title: 'New user request',
    message: `${entry.name} submitted a service request.`,
    meta: { contactId: entry.id, purpose: entry.purpose },
  });
  writeStore(store);
  return res.status(201).json({ message: 'Request submitted successfully', request: entry });
});

app.post('/api/auth/register', (req, res) => {
  const { name, email, password, role, phone } = req.body;
  if (!name || !email || !password || !role) {
    return res.status(400).json({ message: 'name, email, password, role are required' });
  }
  if (!['buyer', 'seller'].includes(role)) {
    return res.status(400).json({ message: 'role must be buyer or seller' });
  }
  const store = readStore();
  if (store.users.some((u) => String(u.email || '').toLowerCase() === String(email).toLowerCase())) {
    return res.status(409).json({ message: 'Email already exists' });
  }

  const user = {
    id: uuidv4(),
    name,
    email: String(email).toLowerCase(),
    passwordHash: bcrypt.hashSync(password, 10),
    role,
    phone: phone || '',
    subscription: {
      plan: 'starter',
      status: 'active',
      activatedAt: new Date().toISOString(),
    },
    createdAt: new Date().toISOString(),
  };

  store.users.push(user);
  store.activities.push({
    id: uuidv4(),
    userId: user.id,
    type: 'register',
    propertyId: null,
    meta: {
      role: user.role,
      email: user.email,
      source: 'web',
    },
    createdAt: new Date().toISOString(),
  });
  writeStore(store);
  const token = createToken(user);
  return res.status(201).json({ token, user: sanitizeUser(user) });
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const emailNeedle = String(email || '').trim().toLowerCase();
    const passwordText = String(password || '');
    if (!emailNeedle || !passwordText) return res.status(400).json({ message: 'email and password are required' });

    const store = readStore();
    const user = store.users.find((u) => String(u.email || '').toLowerCase() === emailNeedle);

    const passwordHash = typeof user?.passwordHash === 'string' ? user.passwordHash : '';
    const isPasswordValid = passwordHash ? bcrypt.compareSync(passwordText, passwordHash) : false;
    if (!user || !isPasswordValid) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    user.lastLoginAt = new Date().toISOString();
    store.activities.push({
      id: uuidv4(),
      userId: user.id,
      type: 'login',
      propertyId: null,
      meta: {
        role: user.role,
        email: user.email,
        source: 'web',
      },
      createdAt: user.lastLoginAt,
    });
    writeStore(store);
    const token = createToken(user);
    return res.json({ token, user: sanitizeUser(user) });
  } catch (error) {
    console.error('Login handler failed:', error?.message || error);
    return res.status(500).json({ message: 'Login temporarily unavailable' });
  }
});

app.post('/api/auth/forgot-password', (req, res) => {
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ message: 'email is required' });
  const store = readStore();
  const user = store.users.find((u) => String(u.email || '').toLowerCase() === String(email).toLowerCase());

  if (user) {
    const resetCode = String(Math.floor(100000 + Math.random() * 900000));
    user.resetPassword = {
      codeHash: hashResetCode(resetCode),
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      createdAt: new Date().toISOString(),
    };
    createNotification(store, {
      userId: user.id,
      type: 'security',
      title: 'Password reset requested',
      message: 'A password reset code was generated for your account.',
      meta: null,
    });
    writeStore(store);

    sendResetCodeEmail({
      to: user.email,
      name: user.name,
      resetCode,
    })
      .then(() => {
        return res.json({ message: 'If this email exists, reset instructions have been sent.' });
      })
      .catch((err) => {
        console.error('Reset email send error:', err.message);
        const isDev = String(process.env.NODE_ENV || 'development') !== 'production';
        return res.status(500).json({
          message: 'Unable to send reset email right now. Check email provider configuration.',
          ...(isDev ? { detail: err.message } : {}),
        });
      });
    return;
  }

  return res.json({ message: 'If this email exists, reset instructions have been sent.' });
});

app.post('/api/auth/reset-password', (req, res) => {
  const { email, code, newPassword } = req.body || {};
  if (!email || !code || !newPassword) {
    return res.status(400).json({ message: 'email, code, and newPassword are required' });
  }
  if (String(newPassword).length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters' });
  }

  const store = readStore();
  const user = store.users.find((u) => String(u.email || '').toLowerCase() === String(email).toLowerCase());
  if (!user || !user.resetPassword) {
    return res.status(400).json({ message: 'Invalid reset request' });
  }

  const expiresAt = new Date(user.resetPassword.expiresAt).getTime();
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
    user.resetPassword = null;
    writeStore(store);
    return res.status(400).json({ message: 'Reset code expired. Please request a new one.' });
  }

  if (hashResetCode(code) !== user.resetPassword.codeHash) {
    return res.status(400).json({ message: 'Invalid reset code' });
  }

  user.passwordHash = bcrypt.hashSync(newPassword, 10);
  user.resetPassword = null;
  createNotification(store, {
    userId: user.id,
    type: 'security',
    title: 'Password updated',
    message: 'Your account password was reset successfully.',
    meta: null,
  });
  writeStore(store);
  return res.json({ message: 'Password reset successful. You can now login.' });
});

app.get('/api/auth/me', authRequired, (req, res) => {
  const store = readStore();
  const user = store.users.find((u) => u.id === req.user.id);
  if (!user) return res.status(404).json({ message: 'User not found' });
  return res.json({ user: sanitizeUser(user) });
});

app.get('/api/properties', (req, res) => {
  try {
    const store = readStore();
    const result = filterProperties(store.properties, req.query);
    return res.json({ count: result.length, properties: result });
  } catch (error) {
    console.error('GET /api/properties failed:', error?.message || error);
    const detail = process.env.NODE_ENV === 'development' ? String(error?.message || error || '') : '';
    return res.status(500).json({ message: 'Unable to load properties right now', ...(detail ? { detail } : {}) });
  }
});

app.get('/api/properties/:id', (req, res) => {
  const store = readStore();
  const property = store.properties.find((p) => p.id === req.params.id);
  if (!property) return res.status(404).json({ message: 'Property not found' });
  return res.json({ property });
});

app.post('/api/properties', authRequired, requireRole('seller', 'admin'), (req, res) => {
  const {
    title,
    description,
    city,
    state,
    district,
    locality,
    address,
    price,
    listingType,
    propertyType,
    bedrooms,
    bathrooms,
    areaSqft,
    image,
    amenities,
  } = req.body;

  if (!title || !city || !price || !listingType || !propertyType) {
    return res.status(400).json({ message: 'title, city, price, listingType, propertyType are required' });
  }

  const store = readStore();
  const now = new Date().toISOString();
  const isSellerSubmission = req.user.role === 'seller';
  const initialStatus = isSellerSubmission ? 'pending' : 'active';
  const property = {
    id: uuidv4(),
    title,
    description: description || '',
    city,
    state: state || '',
    district: district || city,
    locality: locality || '',
    address: address || '',
    price: Number(price),
    listingType,
    propertyType,
    bedrooms: Number(bedrooms || 0),
    bathrooms: Number(bathrooms || 0),
    areaSqft: Number(areaSqft || 0),
    image: isValidImageUrl(image)
      ? image
      : getMappedImage({ title, city, locality, propertyType }),
    amenities: Array.isArray(amenities) ? amenities : String(amenities || '').split(',').map((x) => x.trim()).filter(Boolean),
    sellerId: req.user.id,
    status: initialStatus,
    views: 0,
    createdAt: now,
    updatedAt: now,
  };

  store.properties.push(property);
  if (isSellerSubmission) {
    notifyAdmins(store, {
      type: 'moderation',
      title: 'Property verification required',
      message: `${req.user.name} submitted "${property.title}" for approval.`,
      meta: { propertyId: property.id, status: property.status, sellerId: req.user.id },
    });
    createNotification(store, {
      userId: req.user.id,
      type: 'moderation',
      title: 'Property submitted for review',
      message: `Your listing "${property.title}" is pending admin verification.`,
      meta: { propertyId: property.id, status: property.status },
    });
  }
  writeStore(store);
  return res.status(201).json({
    property,
    message: isSellerSubmission
      ? 'Property submitted for admin verification.'
      : 'Property published successfully.',
  });
});

app.put('/api/properties/:id', authRequired, requireRole('seller', 'admin'), (req, res) => {
  const store = readStore();
  const idx = store.properties.findIndex((p) => p.id === req.params.id);
  if (idx < 0) return res.status(404).json({ message: 'Property not found' });

  const existing = store.properties[idx];
  const isOwner = existing.sellerId === req.user.id || req.user.role === 'admin';
  if (!isOwner) return res.status(403).json({ message: 'Not allowed to edit this property' });

  const updated = {
    ...existing,
    ...req.body,
    district: req.body.district !== undefined ? req.body.district : (existing.district || existing.city || ''),
    price: req.body.price !== undefined ? Number(req.body.price) : existing.price,
    bedrooms: req.body.bedrooms !== undefined ? Number(req.body.bedrooms) : existing.bedrooms,
    bathrooms: req.body.bathrooms !== undefined ? Number(req.body.bathrooms) : existing.bathrooms,
    areaSqft: req.body.areaSqft !== undefined ? Number(req.body.areaSqft) : existing.areaSqft,
    updatedAt: new Date().toISOString(),
  };
  updated.image = isValidImageUrl(updated.image)
    ? updated.image
    : getMappedImage(updated);

  store.properties[idx] = updated;
  writeStore(store);
  return res.json({ property: updated });
});

app.delete('/api/properties/:id', authRequired, requireRole('seller', 'admin'), (req, res) => {
  const store = readStore();
  const idx = store.properties.findIndex((p) => p.id === req.params.id);
  if (idx < 0) return res.status(404).json({ message: 'Property not found' });
  const property = store.properties[idx];
  const isOwner = property.sellerId === req.user.id || req.user.role === 'admin';
  if (!isOwner) return res.status(403).json({ message: 'Not allowed to delete this property' });

  store.properties.splice(idx, 1);
  store.favorites = store.favorites.filter((f) => f.propertyId !== req.params.id);
  writeStore(store);
  return res.json({ message: 'Property deleted' });
});

app.post('/api/properties/:id/view', authRequired, (req, res) => {
  const store = readStore();
  const property = store.properties.find((p) => p.id === req.params.id);
  if (!property) return res.status(404).json({ message: 'Property not found' });
  property.views += 1;
  property.updatedAt = new Date().toISOString();
  trackActivity(store, req.user.id, 'view', property.id);
  writeStore(store);
  return res.json({ views: property.views });
});

app.post('/api/properties/search-log', authRequired, (req, res) => {
  const store = readStore();
  trackActivity(store, req.user.id, 'search', null, req.body || {});
  writeStore(store);
  return res.json({ ok: true });
});

app.get('/api/users/:userId/favorites', authRequired, (req, res) => {
  if (req.user.id !== req.params.userId && req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Not allowed' });
  }
  const store = readStore();
  const favorites = store.favorites
    .filter((f) => f.userId === req.params.userId)
    .map((fav) => ({ ...fav, property: store.properties.find((p) => p.id === fav.propertyId) }))
    .filter((item) => item.property);
  return res.json({ favorites });
});

app.post('/api/users/:userId/favorites/:propertyId', authRequired, (req, res) => {
  if (req.user.id !== req.params.userId && req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Not allowed' });
  }
  const store = readStore();
  const property = store.properties.find((p) => p.id === req.params.propertyId);
  if (!property) return res.status(404).json({ message: 'Property not found' });
  const exists = store.favorites.some((f) => f.userId === req.params.userId && f.propertyId === req.params.propertyId);
  if (exists) return res.status(409).json({ message: 'Already in favorites' });

  const fav = {
    id: uuidv4(),
    userId: req.params.userId,
    propertyId: req.params.propertyId,
    createdAt: new Date().toISOString(),
  };
  store.favorites.push(fav);
  trackActivity(store, req.params.userId, 'favorite', req.params.propertyId);
  writeStore(store);
  return res.status(201).json({ favorite: fav });
});

app.delete('/api/users/:userId/favorites/:propertyId', authRequired, (req, res) => {
  if (req.user.id !== req.params.userId && req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Not allowed' });
  }
  const store = readStore();
  const before = store.favorites.length;
  store.favorites = store.favorites.filter((f) => !(f.userId === req.params.userId && f.propertyId === req.params.propertyId));
  if (before === store.favorites.length) return res.status(404).json({ message: 'Favorite not found' });
  writeStore(store);
  return res.json({ message: 'Removed from favorites' });
});

app.get('/api/recommendations/:userId', authRequired, (req, res) => {
  if (req.user.id !== req.params.userId && req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Not allowed' });
  }
  const store = readStore();
  const recommendations = buildRecommendations(store, req.params.userId);
  return res.json({ recommendations, refreshedAt: new Date().toISOString() });
});

app.post('/api/chat/recommendations', (req, res) => {
  try {
    const { message, filters } = req.body || {};
    if (!String(message || '').trim()) {
      return res.status(400).json({ message: 'Message is required.' });
    }

    const store = readStore();
    const invalidFields = findInvalidChatFilterFields(filters);
    const query = deriveChatSearchQuery(message, filters, store.properties);
    let matches = filterProperties(store.properties, query);

    if (matches.length === 0) {
      matches = filterProperties(store.properties, { search: String(message || '').trim(), sort: 'views' });
    }

    const ranked = scoreChatRecommendations(matches, query).slice(0, 5);
    const recommendations = ranked.map((property) => ({
      id: property.id,
      title: property.title,
      city: property.city,
      district: property.district || property.city,
      state: property.state,
      locality: property.locality,
      price: property.price,
      listingType: property.listingType,
      propertyType: property.propertyType,
      bedrooms: property.bedrooms,
      bathrooms: property.bathrooms,
      areaSqft: property.areaSqft,
      image: property.image,
      amenities: property.amenities || [],
    }));

    return res.json({
      reply: buildChatReplyText(query, matches.length, recommendations),
      warning: invalidFields.length > 0
        ? 'I ignored invalid filters and used best available matches.'
        : '',
      parsedFilters: query,
      totalMatches: matches.length,
      recommendations,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Chat recommendation handler failed:', error);
    try {
      const store = readStore();
      const recommendations = [...store.properties]
        .filter((property) => property.status === 'active')
        .sort((a, b) => Number(b.views || 0) - Number(a.views || 0))
        .slice(0, 5)
        .map((property) => ({
          id: property.id,
          title: property.title,
          city: property.city,
          district: property.district || property.city,
          state: property.state,
          locality: property.locality,
          price: property.price,
          listingType: property.listingType,
          propertyType: property.propertyType,
          bedrooms: property.bedrooms,
          bathrooms: property.bathrooms,
          areaSqft: property.areaSqft,
          image: property.image,
          amenities: property.amenities || [],
        }));
      return res.json({
        reply: 'I had a temporary issue parsing your request. Here are best available matches from our live marketplace.',
        warning: 'Fallback mode was used due to a temporary processing issue.',
        parsedFilters: {
          search: '',
          city: '',
          state: '',
          district: '',
          listingType: '',
          propertyType: '',
          minPrice: '',
          maxPrice: '',
          bedrooms: '',
          sort: 'views',
        },
        totalMatches: recommendations.length,
        recommendations,
        generatedAt: new Date().toISOString(),
      });
    } catch (fallbackError) {
      console.error('Chat fallback failed:', fallbackError);
      return res.status(500).json({ message: 'Unable to process recommendation request right now.' });
    }
  }
});

app.get('/api/seller/properties', authRequired, requireRole('seller', 'admin'), (req, res) => {
  const store = readStore();
  const properties = req.user.role === 'admin'
    ? store.properties
    : store.properties.filter((p) => p.sellerId === req.user.id);
  return res.json({ properties });
});

app.get('/api/admin/stats', authRequired, requireRole('admin'), (req, res) => {
  const store = readStore();
  const activeListings = store.properties.filter((p) => p.status === 'active').length;
  const usersByRole = store.users.reduce((acc, user) => {
    acc[user.role] = (acc[user.role] || 0) + 1;
    return acc;
  }, {});
  const totalViews = store.properties.reduce((sum, p) => sum + (p.views || 0), 0);

  const requestsByStatus = store.contacts.reduce((acc, item) => {
    const status = item.status || 'new';
    acc[status] = (acc[status] || 0) + 1;
    return acc;
  }, {});
  const pendingSubscriptionRequests = store.subscriptionRequests.filter((item) => item.status === 'pending').length;

  return res.json({
    activeListings,
    totalUsers: store.users.length,
    usersByRole,
    totalFavorites: store.favorites.length,
    totalViews,
    totalContacts: store.contacts.length,
    openContacts: (requestsByStatus.new || 0) + (requestsByStatus.in_progress || 0),
    pendingSubscriptionRequests,
    requestsByStatus,
    mostViewed: [...store.properties].sort((a, b) => b.views - a.views).slice(0, 5),
    recentActivities: [...store.activities].slice(-10).reverse(),
  });
});

app.get('/api/admin/users', authRequired, requireRole('admin'), (req, res) => {
  const store = readStore();
  return res.json({ users: store.users.map(sanitizeUser) });
});

app.post('/api/admin/email', authRequired, requireRole('admin'), async (req, res) => {
  const {
    userId,
    to,
    subject,
    message,
    ctaLabel,
    ctaUrl,
  } = req.body || {};

  const store = readStore();
  const targetUser = userId ? store.users.find((entry) => entry.id === userId) : null;
  const recipientEmail = String(targetUser?.email || to || '').trim().toLowerCase();
  if (!recipientEmail) {
    return res.status(400).json({ message: 'Recipient email is required.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
    return res.status(400).json({ message: 'Recipient email format is invalid.' });
  }

  const emailSubject = String(subject || '').trim();
  const emailMessage = String(message || '').trim();
  if (emailSubject.length < 3) {
    return res.status(400).json({ message: 'Subject must be at least 3 characters.' });
  }
  if (emailMessage.length < 10) {
    return res.status(400).json({ message: 'Message must be at least 10 characters.' });
  }

  const safeCtaLabel = String(ctaLabel || '').trim().slice(0, 40);
  const safeCtaUrl = String(ctaUrl || '').trim().slice(0, 300);
  if (safeCtaUrl && !/^https?:\/\/\S+/i.test(safeCtaUrl)) {
    return res.status(400).json({ message: 'CTA URL must start with http:// or https://.' });
  }

  const html = buildProfessionalEmailTemplate({
    recipientName: targetUser?.name || 'User',
    title: emailSubject.slice(0, 120),
    message: emailMessage.slice(0, 2000),
    ctaLabel: safeCtaLabel || '',
    ctaUrl: safeCtaUrl || '',
  });

  try {
    await sendEmailMessage({
      to: recipientEmail,
      subject: `S&D Real Estate - ${emailSubject.slice(0, 120)}`,
      html,
    });
  } catch (err) {
    return res.status(500).json({
      message: 'Unable to send email right now. Check email provider configuration.',
      detail: err.message,
    });
  }

  if (targetUser) {
    createNotification(store, {
      userId: targetUser.id,
      type: 'info',
      title: 'You received a message',
      message: 'A new update was sent to your email from the S&D Real Estate team.',
      meta: { channel: 'email' },
    });
    writeStore(store);
  }

  return res.json({ message: `Professional email sent to ${recipientEmail}.` });
});

app.get('/api/admin/pricing', authRequired, requireRole('admin'), (req, res) => {
  const store = readStore();
  return res.json({ pricing: store.pricing || getDefaultPricingConfig() });
});

app.patch('/api/admin/pricing', authRequired, requireRole('admin'), (req, res) => {
  const { plans } = req.body || {};
  if (!Array.isArray(plans) || plans.length === 0) {
    return res.status(400).json({ message: 'plans array is required' });
  }

  const normalizedPlans = [];
  for (let index = 0; index < plans.length; index += 1) {
    const plan = plans[index] || {};
    const monthlyPrice = Number(plan.monthlyPrice);
    if (!Number.isFinite(monthlyPrice) || monthlyPrice < 0) {
      return res.status(400).json({ message: `Invalid monthlyPrice for plan at index ${index}` });
    }
    normalizedPlans.push({
      id: String(plan.id || plan.name || `plan-${index + 1}`).toLowerCase().replace(/\s+/g, '-'),
      name: String(plan.name || `Plan ${index + 1}`).slice(0, 40),
      monthlyPrice: Math.round(monthlyPrice),
      badge: String(plan.badge || '').slice(0, 60),
      points: Array.isArray(plan.points)
        ? plan.points.map((point) => String(point).slice(0, 120)).filter(Boolean).slice(0, 8)
        : [],
      cta: String(plan.cta || 'Contact Sales').slice(0, 40),
      featured: Boolean(plan.featured),
    });
  }

  const store = readStore();
  store.pricing = {
    ...(store.pricing || getDefaultPricingConfig()),
    plans: normalizedPlans,
    updatedAt: new Date().toISOString(),
    updatedBy: req.user.id,
  };
  writeStore(store);
  return res.json({ pricing: store.pricing, message: 'Pricing updated successfully' });
});

app.get('/api/subscriptions/me', authRequired, (req, res) => {
  const store = readStore();
  const user = store.users.find((entry) => entry.id === req.user.id);
  if (!user) return res.status(404).json({ message: 'User not found' });
  const activeRequest = store.subscriptionRequests
    .filter((item) => item.userId === req.user.id && item.status === 'pending')
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0] || null;
  return res.json({
    subscription: user.subscription || { plan: 'starter', status: 'active' },
    activeRequest,
  });
});

app.get('/api/subscriptions/requests/me', authRequired, (req, res) => {
  const store = readStore();
  const requests = store.subscriptionRequests
    .filter((item) => item.userId === req.user.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return res.json({ requests });
});

app.post('/api/subscriptions/request', authRequired, requireRole('buyer', 'seller'), (req, res) => {
  const { plan, billingCycle, note } = req.body || {};
  if (!['professional', 'enterprise'].includes(plan)) {
    return res.status(400).json({ message: 'plan must be professional or enterprise' });
  }
  if (billingCycle && !['monthly', 'yearly'].includes(billingCycle)) {
    return res.status(400).json({ message: 'billingCycle must be monthly or yearly' });
  }

  const store = readStore();
  const user = store.users.find((entry) => entry.id === req.user.id);
  if (!user) return res.status(404).json({ message: 'User not found' });

  if ((user.subscription?.plan || 'starter') === plan && (user.subscription?.status || 'active') === 'active') {
    return res.status(409).json({ message: `Your ${plan} subscription is already active` });
  }

  const existingPending = store.subscriptionRequests.find((item) => item.userId === req.user.id && item.status === 'pending');
  if (existingPending) {
    return res.status(409).json({ message: 'You already have a pending subscription request' });
  }

  const request = {
    id: uuidv4(),
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    requestedPlan: plan,
    billingCycle: billingCycle || 'monthly',
    note: String(note || '').slice(0, 300),
    status: 'pending',
    adminComment: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    reviewedAt: null,
    reviewedBy: null,
  };

  user.subscription = {
    ...(user.subscription || {}),
    status: 'pending',
  };
  store.subscriptionRequests.push(request);
  notifyAdmins(store, {
    type: 'subscription',
    title: 'Subscription approval pending',
    message: `${user.name} requested ${request.requestedPlan} (${request.billingCycle}).`,
    meta: { requestId: request.id, requestedPlan: request.requestedPlan },
  });
  createNotification(store, {
    userId: user.id,
    type: 'subscription',
    title: 'Subscription request submitted',
    message: `Your ${request.requestedPlan} request is pending admin approval.`,
    meta: { requestId: request.id, status: 'pending' },
  });
  writeStore(store);
  return res.status(201).json({ message: 'Subscription request submitted to admin', request });
});

app.get('/api/admin/subscription-requests', authRequired, requireRole('admin'), (req, res) => {
  const store = readStore();
  const { status = 'all', search = '' } = req.query;
  let requests = [...store.subscriptionRequests];
  if (status !== 'all') requests = requests.filter((item) => item.status === status);
  if (search) {
    const needle = String(search).toLowerCase();
    requests = requests.filter((item) => (
      `${item.name} ${item.email} ${item.requestedPlan} ${item.role}`.toLowerCase().includes(needle)
    ));
  }
  requests.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return res.json({ requests });
});

app.patch('/api/admin/subscription-requests/:id', authRequired, requireRole('admin'), (req, res) => {
  const { decision, adminComment } = req.body || {};
  if (!['approved', 'rejected'].includes(decision)) {
    return res.status(400).json({ message: 'decision must be approved or rejected' });
  }
  const store = readStore();
  const request = store.subscriptionRequests.find((item) => item.id === req.params.id);
  if (!request) return res.status(404).json({ message: 'Subscription request not found' });
  if (request.status !== 'pending') {
    return res.status(409).json({ message: 'Request is already processed' });
  }
  const user = store.users.find((entry) => entry.id === request.userId);
  if (!user) return res.status(404).json({ message: 'Target user not found' });

  request.status = decision;
  request.adminComment = String(adminComment || '').slice(0, 300);
  request.reviewedBy = req.user.id;
  request.reviewedAt = new Date().toISOString();
  request.updatedAt = request.reviewedAt;

  if (decision === 'approved') {
    user.subscription = {
      plan: request.requestedPlan,
      status: 'active',
      activatedAt: new Date().toISOString(),
    };
  } else {
    user.subscription = {
      ...(user.subscription || {}),
      status: 'active',
    };
  }

  createNotification(store, {
    userId: user.id,
    type: 'subscription',
    title: `Subscription ${decision}`,
    message: decision === 'approved'
      ? `Your ${request.requestedPlan} subscription is now active.`
      : `Your ${request.requestedPlan} request was rejected. You remain on ${user.subscription?.plan || 'starter'}.`,
    meta: { requestId: request.id, status: decision, plan: request.requestedPlan },
  });

  writeStore(store);
  return res.json({ message: `Subscription request ${decision}`, request, user: sanitizeUser(user) });
});

app.delete('/api/admin/subscription-requests/:id', authRequired, requireRole('admin'), (req, res) => {
  const store = readStore();
  const idx = store.subscriptionRequests.findIndex((item) => item.id === req.params.id);
  if (idx < 0) return res.status(404).json({ message: 'Subscription request not found' });

  const request = store.subscriptionRequests[idx];
  store.subscriptionRequests.splice(idx, 1);

  const user = store.users.find((entry) => entry.id === request.userId);
  if (user) {
    createNotification(store, {
      userId: user.id,
      type: 'subscription',
      title: 'Subscription request removed',
      message: `Your ${request.requestedPlan} request entry was removed by admin.`,
      meta: { requestId: request.id, status: 'deleted', plan: request.requestedPlan },
    });
  }

  writeStore(store);
  return res.json({ message: 'Subscription request deleted successfully' });
});

app.delete('/api/admin/users/:id', authRequired, requireRole('admin'), (req, res) => {
  const store = readStore();
  if (req.params.id === req.user.id) return res.status(400).json({ message: 'Admin cannot delete own account' });
  const before = store.users.length;
  store.users = store.users.filter((u) => u.id !== req.params.id);
  if (before === store.users.length) return res.status(404).json({ message: 'User not found' });

  const removedPropertyIds = store.properties.filter((p) => p.sellerId === req.params.id).map((p) => p.id);
  store.properties = store.properties.filter((p) => p.sellerId !== req.params.id);
  store.favorites = store.favorites.filter((f) => f.userId !== req.params.id && !removedPropertyIds.includes(f.propertyId));
  store.notifications = store.notifications.filter((item) => item.userId !== req.params.id);
  writeStore(store);
  return res.json({ message: 'User removed' });
});

app.patch('/api/admin/properties/:id/status', authRequired, requireRole('admin'), (req, res) => {
  const { status } = req.body;
  if (!['pending', 'active', 'blocked', 'sold'].includes(status)) {
    return res.status(400).json({ message: 'status must be pending, active, blocked, or sold' });
  }
  const store = readStore();
  const property = store.properties.find((p) => p.id === req.params.id);
  if (!property) return res.status(404).json({ message: 'Property not found' });
  const previousStatus = property.status;
  property.status = status;
  property.updatedAt = new Date().toISOString();
  if (property.sellerId) {
    createNotification(store, {
      userId: property.sellerId,
      type: 'moderation',
      title: status === 'active' ? 'Property approved' : status === 'blocked' ? 'Property rejected' : 'Property status updated',
      message: status === 'active'
        ? `Your property "${property.title}" has been approved and published.`
        : status === 'blocked'
          ? `Your property "${property.title}" was rejected by admin.`
          : `Your property "${property.title}" status changed from ${previousStatus} to ${status}.`,
      meta: { propertyId: property.id, status, previousStatus },
    });
  }
  writeStore(store);
  return res.json({ property });
});

app.get('/api/admin/contacts', authRequired, requireRole('admin'), (req, res) => {
  const store = readStore();
  const { status, type, search } = req.query;
  let contacts = [...store.contacts];

  if (status && status !== 'all') {
    contacts = contacts.filter((item) => item.status === status);
  }
  if (type && type !== 'all') {
    contacts = contacts.filter((item) => item.type === type);
  }
  if (search) {
    const needle = String(search).toLowerCase();
    contacts = contacts.filter((item) => (
      `${item.name} ${item.email} ${item.purpose} ${item.message}`.toLowerCase().includes(needle)
    ));
  }

  contacts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const counts = contacts.reduce((acc, item) => {
    const key = item.status || 'new';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  return res.json({
    contacts,
    summary: {
      total: contacts.length,
      new: counts.new || 0,
      inProgress: counts.in_progress || 0,
      resolved: counts.resolved || 0,
      closed: counts.closed || 0,
    },
  });
});

app.patch('/api/admin/contacts/:id', authRequired, requireRole('admin'), (req, res) => {
  const { status, priority, adminNote } = req.body || {};
  const allowedStatus = ['new', 'in_progress', 'resolved', 'closed'];
  const allowedPriority = ['low', 'normal', 'high', 'urgent'];

  if (status && !allowedStatus.includes(status)) {
    return res.status(400).json({ message: 'status must be new, in_progress, resolved, or closed' });
  }
  if (priority && !allowedPriority.includes(priority)) {
    return res.status(400).json({ message: 'priority must be low, normal, high, or urgent' });
  }

  const store = readStore();
  const contact = store.contacts.find((item) => item.id === req.params.id);
  if (!contact) return res.status(404).json({ message: 'Inquiry/request not found' });

  if (status) contact.status = status;
  if (priority) contact.priority = priority;
  if (typeof adminNote === 'string') contact.adminNote = adminNote.trim().slice(0, 500);
  contact.assignedTo = req.user.id;
  contact.updatedAt = new Date().toISOString();
  if (contact.status === 'resolved' || contact.status === 'closed') {
    contact.resolvedAt = contact.resolvedAt || new Date().toISOString();
  } else {
    contact.resolvedAt = null;
  }

  const targetUser = store.users.find((entry) => String(entry.email || '').toLowerCase() === String(contact.email || '').toLowerCase());
  if (targetUser) {
    createNotification(store, {
      userId: targetUser.id,
      type: 'request',
      title: 'Request status updated',
      message: `Your "${contact.purpose}" request is now ${contact.status.replace('_', ' ')}.`,
      meta: { contactId: contact.id, status: contact.status },
    });
  }

  writeStore(store);
  return res.json({ contact, message: 'Inquiry/request updated successfully' });
});

app.delete('/api/admin/contacts/:id', authRequired, requireRole('admin'), (req, res) => {
  const store = readStore();
  const idx = store.contacts.findIndex((item) => item.id === req.params.id);
  if (idx < 0) return res.status(404).json({ message: 'Inquiry/request not found' });

  const deleted = store.contacts[idx];
  store.contacts.splice(idx, 1);

  const targetUser = store.users.find((entry) => String(entry.email || '').toLowerCase() === String(deleted.email || '').toLowerCase());
  if (targetUser) {
    createNotification(store, {
      userId: targetUser.id,
      type: 'request',
      title: 'Request closed by admin',
      message: `Your "${deleted.purpose}" entry has been removed by admin.`,
      meta: { contactId: deleted.id, status: 'deleted' },
    });
  }

  writeStore(store);
  return res.json({ message: 'Inquiry/request deleted successfully' });
});

registerNotificationRoutes(app, {
  authRequired,
  readStore,
  writeStore,
});

app.use((err, _req, res, next) => {
  void next;
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return res.status(413).json({ message: 'Uploaded image is too large. Please use a smaller photo.' });
  }
  console.error(err);
  const detail = process.env.NODE_ENV === 'development' ? String(err?.message || err || '') : '';
  return res.status(500).json({ message: 'Internal server error', ...(detail ? { detail } : {}) });
});

async function startServer() {
  try {
    await initStore({
      seedStoreFactory: seedStore,
      legacyJsonPath: legacyStorePath,
    });

    const bootStore = readStore();
    const activeProperties = bootStore.properties.filter((property) => property.status === 'active');
    const coverageStates = new Set(activeProperties.map((property) => property.state).filter(Boolean));
    const coverageDistricts = new Set(
      activeProperties.map((property) => `${property.state || ''}::${property.district || property.city || ''}`),
    );

    app.listen(PORT, () => {
      const activeMode = getActiveStorageMode();
      console.log(`S&D API listening on http://localhost:${PORT}`);
      console.log(`Storage mode: ${activeMode}`);
      if (activeMode === 'local_json_fallback') {
        console.warn('MongoDB connection unavailable. Running with local JSON fallback storage.');
      } else {
        console.log('MongoDB connected.');
      }
      console.log(`National listing coverage: ${coverageStates.size} states/UTs, ${coverageDistricts.size} districts, ${activeProperties.length} active cards`);
      const emailWarnings = validateEmailConfig();
      if (emailWarnings.length > 0) {
        console.warn('Email configuration warnings:');
        emailWarnings.forEach((warning) => console.warn(`- ${warning}`));
      }
    });
  } catch (error) {
    console.error('Server bootstrap failed:', error?.message || error);
    process.exit(1);
  }
}

startServer();




