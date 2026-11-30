'use strict';

const path = require('path');
const crypto = require('crypto');

require('dotenv').config({ path: path.resolve(process.cwd(), '.env') });

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProduction = NODE_ENV === 'production';

function bool(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function int(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

// Session secret: require in production; generate ephemeral in dev (sessions won't survive restart).
let sessionSecret = process.env.SESSION_SECRET || '';
if (!sessionSecret) {
  if (isProduction) {
    throw new Error('SESSION_SECRET is required in production.');
  }
  sessionSecret = crypto.randomBytes(32).toString('hex');
  // eslint-disable-next-line no-console
  console.warn('[ayaka-sync] SESSION_SECRET not set; using ephemeral dev secret. Sessions reset on restart.');
}

const env = {
  NODE_ENV,
  isProduction,
  PORT: int(process.env.PORT, 3000),
  APP_URL: process.env.APP_URL || `http://localhost:${int(process.env.PORT, 3000)}`,

  DATABASE_URL: process.env.DATABASE_URL || '',
  AUTO_MIGRATE: bool(process.env.AUTO_MIGRATE, false),
  DB_STATEMENT_TIMEOUT_MS: int(process.env.DB_STATEMENT_TIMEOUT_MS, 15000),

  SESSION_SECRET: sessionSecret,
  SESSION_MAX_AGE_MS: int(process.env.SESSION_MAX_AGE_MS, 1000 * 60 * 60 * 24 * 7),
  COOKIE_SECURE: (process.env.COOKIE_SECURE || 'auto').toLowerCase(),

  // Downloader provider
  DOWNLOADER_PROVIDER_URL: (process.env.DOWNLOADER_PROVIDER_URL || '').replace(/\/+$/, ''),
  DOWNLOADER_PROVIDER_API_KEY: process.env.DOWNLOADER_PROVIDER_API_KEY || '',
  DOWNLOADER_PROVIDER_TIMEOUT_MS: int(process.env.DOWNLOADER_PROVIDER_TIMEOUT_MS, 15000),
  DOWNLOADER_ALLOWED_HOSTS: (process.env.DOWNLOADER_ALLOWED_HOSTS || '')
    .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),

  // Email provider
  EMAIL_PROVIDER_API_KEY: process.env.EMAIL_PROVIDER_API_KEY || '',
  EMAIL_PROVIDER_URL: (process.env.EMAIL_PROVIDER_URL || '').replace(/\/+$/, ''),
  EMAIL_FROM: process.env.EMAIL_FROM || 'no-reply@ayakasync.local',

  // Alight Motion official provider
  ALIGHT_MOTION_PROVIDER_URL: (process.env.ALIGHT_MOTION_PROVIDER_URL || '').replace(/\/+$/, ''),
  ALIGHT_MOTION_PROVIDER_API_KEY: process.env.ALIGHT_MOTION_PROVIDER_API_KEY || '',

  // AI provider
  AI_PROVIDER_API_KEY: process.env.AI_PROVIDER_API_KEY || '',
  AI_PROVIDER_URL: (process.env.AI_PROVIDER_URL || '').replace(/\/+$/, ''),
  AI_PROVIDER_MODEL: process.env.AI_PROVIDER_MODEL || '',

  // CDN / object storage
  CDN_BASE_URL: (process.env.CDN_BASE_URL || '').replace(/\/+$/, ''),
  OBJECT_STORAGE_URL: (process.env.OBJECT_STORAGE_URL || '').replace(/\/+$/, ''),
  OBJECT_STORAGE_API_KEY: process.env.OBJECT_STORAGE_API_KEY || '',

  // Media converter
  UPLOAD_MAX_BYTES: int(process.env.UPLOAD_MAX_BYTES, 50 * 1024 * 1024),
  CONVERSION_MAX_OUTPUT_BYTES: int(process.env.CONVERSION_MAX_OUTPUT_BYTES, 100 * 1024 * 1024),
  CONVERSION_TTL_MS: int(process.env.CONVERSION_TTL_MS, 1000 * 60 * 60),
  STORAGE_DIR: process.env.STORAGE_DIR || path.resolve(process.cwd(), 'storage'),

  // Rate limiting
  RATE_LIMIT_WINDOW_MS: int(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
  RATE_LIMIT_MAX: int(process.env.RATE_LIMIT_MAX, 300),
  AUTH_RATE_LIMIT_MAX: int(process.env.AUTH_RATE_LIMIT_MAX, 10),
  DOWNLOAD_RATE_LIMIT_MAX: int(process.env.DOWNLOAD_RATE_LIMIT_MAX, 30),
  ACTIVATION_RATE_LIMIT_MAX: int(process.env.ACTIVATION_RATE_LIMIT_MAX, 10),
  AI_RATE_LIMIT_MAX: int(process.env.AI_RATE_LIMIT_MAX, 20),
};

module.exports = { env, isProduction };
