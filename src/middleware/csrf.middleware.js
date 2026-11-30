'use strict';

const crypto = require('crypto');

const CSRF_HEADER = 'x-csrf-token';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function timingSafeEqual(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

// Returns (and lazily creates) a per-session CSRF token.
function getCsrfToken(req) {
  if (!req.session) return null;
  if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(24).toString('hex');
  return req.session.csrfToken;
}

// Rejects state-changing requests without a matching token header.
function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  // Only enforce when we have a session to bind to.
  if (!req.session) return next();
  const expected = req.session.csrfToken;
  const provided = req.headers[CSRF_HEADER] || req.body?._csrf;
  if (!expected || !provided || !timingSafeEqual(expected, provided)) {
    return res.status(403).json({ error: { code: 'csrf_failed', message: 'CSRF token missing or invalid.' } });
  }
  next();
}

module.exports = { csrfProtection, getCsrfToken, CSRF_HEADER };
