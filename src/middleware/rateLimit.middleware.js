'use strict';

const rateLimit = require('express-rate-limit');
const { env } = require('../config/env');

function makeLimiter({ windowMs, max, name }) {
  return rateLimit({
    windowMs: windowMs ?? env.RATE_LIMIT_WINDOW_MS,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ error: { code: 'rate_limited', message: `Too many requests (${name}). Try again later.` } }),
  });
}

const globalLimiter = makeLimiter({ max: env.RATE_LIMIT_MAX, name: 'global' });
const authLimiter = makeLimiter({ max: env.AUTH_RATE_LIMIT_MAX, name: 'auth' });
const downloadLimiter = makeLimiter({ max: env.DOWNLOAD_RATE_LIMIT_MAX, name: 'download' });
const activationLimiter = makeLimiter({ max: env.ACTIVATION_RATE_LIMIT_MAX, name: 'activation' });
const aiLimiter = makeLimiter({ max: env.AI_RATE_LIMIT_MAX, name: 'ai' });
const convertLimiter = makeLimiter({ max: env.DOWNLOAD_RATE_LIMIT_MAX, name: 'convert' });

module.exports = { globalLimiter, authLimiter, downloadLimiter, activationLimiter, aiLimiter, convertLimiter, makeLimiter };
