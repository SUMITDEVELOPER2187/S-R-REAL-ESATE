import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { ALLOW_LOCAL_FALLBACK, MONGODB_URI, STORAGE_MODE } from '../config/env.js';
import { AppStoreModel } from './appStoreModel.js';
import {
  UserModel,
  PropertyModel,
  FavoriteModel,
  ActivityModel,
  NotificationModel,
  ContactModel,
  SubscriptionRequestModel,
  PricingConfigModel,
} from './collectionModels.js';

const STORE_KEY = 'main';
const PRICING_KEY = 'default';
const MODE_COLLECTIONS = 'collections';
const MODE_SINGLE_DOC = 'app_store';
const MODE_LOCAL_FALLBACK = 'local_json_fallback';

const COLLECTIONS = [
  ['users', UserModel],
  ['properties', PropertyModel],
  ['favorites', FavoriteModel],
  ['activities', ActivityModel],
  ['notifications', NotificationModel],
  ['contacts', ContactModel],
  ['subscriptionRequests', SubscriptionRequestModel],
];

let storeCache = null;
let pendingFlush = Promise.resolve();
let flushTimer = null;
let activeStorageMode = getStoreMode();
let localFallbackPath = '';

function cloneStore(payload) {
  return JSON.parse(JSON.stringify(payload));
}

function getStoreMode() {
  return STORAGE_MODE === MODE_SINGLE_DOC ? MODE_SINGLE_DOC : MODE_COLLECTIONS;
}

async function connectMongo() {
  if (mongoose.connection.readyState === 1) return;
  await mongoose.connect(MONGODB_URI, {
    serverSelectionTimeoutMS: 8000,
  });
}

function loadFromLocalFallback() {
  if (!localFallbackPath || !fs.existsSync(localFallbackPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(localFallbackPath, 'utf-8'));
  } catch (error) {
    console.warn('Local fallback read failed:', error?.message || error);
    return null;
  }
}

function persistToLocalFallback(store) {
  if (!localFallbackPath) return;
  try {
    fs.mkdirSync(path.dirname(localFallbackPath), { recursive: true });
  } catch {
    // no-op; write below will report any real failure
  }
  try {
    fs.writeFileSync(localFallbackPath, JSON.stringify(store, null, 2), 'utf-8');
  } catch (error) {
    console.error('Local fallback write failed:', error?.message || error);
  }
}

async function syncCollection(Model, docs = []) {
  if (!Array.isArray(docs) || docs.length === 0) {
    await Model.deleteMany({});
    return;
  }

  const normalized = docs
    .filter((doc) => doc && typeof doc === 'object' && !Array.isArray(doc))
    .map((doc) => ({ ...doc }));
  const ids = normalized.map((doc) => doc.id).filter(Boolean);

  const operations = normalized
    .filter((doc) => doc.id)
    .map((doc) => ({
      replaceOne: {
        filter: { id: doc.id },
        replacement: doc,
        upsert: true,
      },
    }));

  if (operations.length > 0) {
    await Model.bulkWrite(operations, { ordered: false });
  }

  if (ids.length > 0) {
    await Model.deleteMany({ id: { $nin: ids } });
  } else {
    await Model.deleteMany({});
  }
}

async function persistToCollections(store) {
  await Promise.all(COLLECTIONS.map(([field, Model]) => syncCollection(Model, store[field] || [])));

  if (store.pricing && typeof store.pricing === 'object') {
    await PricingConfigModel.findOneAndUpdate(
      { key: PRICING_KEY },
      { ...store.pricing, key: PRICING_KEY },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  }
}

async function loadFromCollections() {
  const stripMeta = (doc) => {
    if (!doc || typeof doc !== 'object') return doc;
    const next = { ...doc };
    delete next._id;
    delete next.__v;
    return next;
  };
  const stripPricingMeta = (doc) => {
    const next = stripMeta(doc);
    if (!next || typeof next !== 'object') return next;
    delete next.createdAt;
    delete next.updatedAt;
    return next;
  };

  const [
    users,
    properties,
    favorites,
    activities,
    notifications,
    contacts,
    subscriptionRequests,
    pricing,
  ] = await Promise.all([
    UserModel.find({}).lean(),
    PropertyModel.find({}).lean(),
    FavoriteModel.find({}).lean(),
    ActivityModel.find({}).lean(),
    NotificationModel.find({}).lean(),
    ContactModel.find({}).lean(),
    SubscriptionRequestModel.find({}).lean(),
    PricingConfigModel.findOne({ key: PRICING_KEY }).lean(),
  ]);

  return {
    users: users.map(stripMeta),
    properties: properties.map(stripMeta),
    favorites: favorites.map(stripMeta),
    activities: activities.map(stripMeta),
    notifications: notifications.map(stripMeta),
    contacts: contacts.map(stripMeta),
    requests: [],
    subscriptionRequests: subscriptionRequests.map(stripMeta),
    pricing: pricing ? stripPricingMeta(pricing) : null,
  };
}

async function collectionsHaveData() {
  const counts = await Promise.all([
    UserModel.estimatedDocumentCount(),
    PropertyModel.estimatedDocumentCount(),
    ContactModel.estimatedDocumentCount(),
  ]);
  return counts.some((count) => count > 0);
}

async function persistSingleDocStore(store) {
  await AppStoreModel.findOneAndUpdate(
    { key: STORE_KEY },
    { $set: { data: store } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

function scheduleFlush() {
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    pendingFlush = pendingFlush
      .then(async () => {
        if (!storeCache) return;
        if (activeStorageMode === MODE_LOCAL_FALLBACK) {
          persistToLocalFallback(storeCache);
          return;
        }
        if (getStoreMode() === MODE_SINGLE_DOC) {
          await persistSingleDocStore(storeCache);
        } else {
          await persistToCollections(storeCache);
        }
      })
      .catch((error) => {
        console.error('Mongo flush failed:', error?.message || error);
      });
  }, 20);
}

export async function initStore({ seedStoreFactory, legacyJsonPath }) {
  localFallbackPath = ALLOW_LOCAL_FALLBACK ? (legacyJsonPath || '') : '';
  await connectMongo().catch((error) => {
    if (!ALLOW_LOCAL_FALLBACK) {
      throw error;
    }
    activeStorageMode = MODE_LOCAL_FALLBACK;
    console.warn('MongoDB unavailable. Falling back to local JSON store:', error?.message || error);
  });

  if (activeStorageMode !== MODE_LOCAL_FALLBACK) {
    activeStorageMode = getStoreMode();
  }

  if (activeStorageMode === MODE_LOCAL_FALLBACK) {
    const localExisting = loadFromLocalFallback();
    if (localExisting) {
      storeCache = cloneStore(localExisting);
      return;
    }
    const seeded = seedStoreFactory();
    storeCache = cloneStore(seeded);
    persistToLocalFallback(storeCache);
    return;
  }

  const mode = getStoreMode();

  if (mode === MODE_SINGLE_DOC) {
    const existing = await AppStoreModel.findOne({ key: STORE_KEY }).lean();
    if (existing?.data) {
      storeCache = cloneStore(existing.data);
      return;
    }
  } else {
    if (await collectionsHaveData()) {
      storeCache = cloneStore(await loadFromCollections());
      return;
    }

    const appStoreDoc = await AppStoreModel.findOne({ key: STORE_KEY }).lean();
    if (appStoreDoc?.data) {
      storeCache = cloneStore(appStoreDoc.data);
      await persistToCollections(storeCache);
      return;
    }
  }

  if (legacyJsonPath && fs.existsSync(legacyJsonPath)) {
    try {
      const legacy = JSON.parse(fs.readFileSync(legacyJsonPath, 'utf-8'));
      storeCache = cloneStore(legacy);
      if (mode === MODE_SINGLE_DOC) {
        await persistSingleDocStore(storeCache);
      } else {
        await persistToCollections(storeCache);
      }
      return;
    } catch (error) {
      console.warn('Legacy JSON import failed, falling back to seed data:', error?.message || error);
    }
  }

  const seeded = seedStoreFactory();
  storeCache = cloneStore(seeded);
  if (mode === MODE_SINGLE_DOC) {
    await persistSingleDocStore(storeCache);
  } else {
    await persistToCollections(storeCache);
  }
}

export function readStore() {
  if (!storeCache) {
    throw new Error('Store not initialized. Start server after initStore().');
  }
  return cloneStore(storeCache);
}

export function writeStore(nextStore) {
  storeCache = cloneStore(nextStore);
  scheduleFlush();
}

export async function flushStore() {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
    pendingFlush = pendingFlush.then(async () => {
      if (!storeCache) return;
      if (activeStorageMode === MODE_LOCAL_FALLBACK) {
        persistToLocalFallback(storeCache);
        return;
      }
      if (getStoreMode() === MODE_SINGLE_DOC) {
        await persistSingleDocStore(storeCache);
      } else {
        await persistToCollections(storeCache);
      }
    });
  }
  await pendingFlush;
}

export function getActiveStorageMode() {
  return activeStorageMode;
}
