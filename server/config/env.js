/* global process */

export const PORT = process.env.PORT || 4000;
export const JWT_SECRET = process.env.JWT_SECRET || 'sd-real-estate-dev-secret';
export const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/sd_real_estate';
export const STORAGE_MODE = String(process.env.STORAGE_MODE || 'collections').toLowerCase();
export const ALLOW_LOCAL_FALLBACK = String(process.env.ALLOW_LOCAL_FALLBACK || 'false').toLowerCase() === 'true';

export const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
export const RESEND_FROM_EMAIL = process.env.RESEND_FROM_EMAIL || '';
export const EMAIL_PROVIDER = String(process.env.EMAIL_PROVIDER || 'auto').toLowerCase();

export const SMTP_HOST = process.env.SMTP_HOST || '';
export const SMTP_PORT = Number(process.env.SMTP_PORT || 587);
export const SMTP_SECURE = String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true';
export const SMTP_USER = process.env.SMTP_USER || '';
export const SMTP_PASS = process.env.SMTP_PASS || '';
export const SMTP_FROM_EMAIL = process.env.SMTP_FROM_EMAIL || '';
