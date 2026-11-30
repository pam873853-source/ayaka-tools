'use strict';

const { env } = require('../config/env');
const { sanitize } = require('../utils/security');

function errorMiddleware(err, req, res, _next) {
  // Multer upload errors -> 400
  if (err && err.name === 'MulterError') {
    return res.status(400).json({ error: { code: err.code || 'upload_error', message: err.message } });
  }
  const status = err.status || err.statusCode || 500;
  const code = err.code || (status === 500 ? 'internal_error' : 'error');
  // Never leak internals / stack / secrets in production.
  const message = status === 500 && env.isProduction ? 'Internal server error.' : (err.message || 'Error');

  // eslint-disable-next-line no-console
  console.error(`[error] ${req.method} ${req.originalUrl} -> ${status}`, err.message);

  if (res.headersSent) return; // can't change response now
  res.status(status).json({
    error: { code, message, ...(err.details ? { details: sanitize(err.details) } : {}) },
  });
}

function notFoundMiddleware(req, res) {
  res.status(404).json({ error: { code: 'not_found', message: `Route not found: ${req.originalUrl}` } });
}

module.exports = { errorMiddleware, notFoundMiddleware };
