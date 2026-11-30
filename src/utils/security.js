'use strict';

// Hash IPs before storing. Never store raw secrets. Salt from session secret.
const crypto = require('crypto');
const { env } = require('../config/env');

function hashIp(ip) {
  if (!ip) return null;
  const salt = env.SESSION_SECRET;
  return crypto.createHash('sha256').update(`${salt}:ip:${ip}`).digest('hex').slice(0, 32);
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function safeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    account_status: row.account_status,
    email_verified: row.email_verified,
    role: row.role,
    created_at: row.created_at,
    updated_at: row.updated_at,
    last_login_at: row.last_login_at,
  };
}

// Strip anything that could be a secret from objects before logging/returning.
const SECRET_KEYS = new Set([
  'password', 'password_hash', 'token', 'access_token', 'refresh_token', 'idToken', 'id_token',
  'oobCode', 'authorization', 'api_key', 'apikey', 'secret', 'session', 'cookie', 'set-cookie',
  'DATABASE_URL', 'SESSION_SECRET', 'email_verification_token_hash', 'password_reset_token_hash',
]);

function sanitize(value, depth = 0) {
  if (depth > 6 || value == null) return value;
  if (Array.isArray(value)) return value.map((v) => sanitize(v, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SECRET_KEYS.has(k) || /(token|secret|password|api[-_]?key|authorization)/i.test(k)) {
        out[k] = '[redacted]';
      } else {
        out[k] = sanitize(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

module.exports = { hashIp, hashToken, safeUser, sanitize };
