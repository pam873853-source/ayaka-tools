'use strict';

const { query } = require('../config/database');
const { sanitize } = require('../utils/security');
const { hashIp } = require('../utils/security');

function clientIp(req) {
  // trust proxy is set in app; req.ip already accounts for it.
  return req.ip || req.connection?.remoteAddress || '';
}

// Records a real API request log + terminal event. Never logs secrets.
function requestLogMiddleware(logBus) {
  return (req, res, next) => {
    const start = process.hrtime.bigint();
    const ipHash = hashIp(clientIp(req));

    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
      const route = req.route ? `${req.baseUrl}${req.route.path}` : req.baseUrl + req.path;
      const statusCode = res.statusCode;
      const userId = req.user?.id || null;

      const safeMeta = sanitize({
        query: req.query,
        // do not log request body contents
      });

      // fire-and-forget DB insert
      query(
        `INSERT INTO api_logs (user_id, method, path, route, status_code, ip_hash, user_agent, duration_ms, request_meta, error_message)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [userId, req.method, req.originalUrl.slice(0, 500), String(route).slice(0, 500), statusCode, ipHash,
          (req.headers['user-agent'] || '').slice(0, 300), Math.round(durationMs), JSON.stringify(safeMeta),
          statusCode >= 400 ? `HTTP ${statusCode}` : null],
      ).catch(() => {});

      if (logBus) {
        logBus.emitLog('REQUEST', `${req.method} ${req.originalUrl} -> ${statusCode}`);
      }
    });

    next();
  };
}

// Tracks unique visitors (hashed IP + session). Real visitor_logs rows.
function visitorMiddleware() {
  return (req, res, next) => {
    try {
      const path = req.originalUrl.split('?')[0].slice(0, 500);
      const sessionId = req.sessionID || null;
      const ipHash = hashIp(clientIp(req));
      const userAgent = (req.headers['user-agent'] || '').slice(0, 300);
      const referrer = (req.headers.referer || '').slice(0, 500);
      const userId = req.user?.id || null;
      query(
        `INSERT INTO visitor_logs (session_id, ip_hash, user_id, path, referrer, user_agent) VALUES ($1,$2,$3,$4,$5,$6)`,
        [sessionId, ipHash, userId, path, referrer, userAgent],
      ).catch(() => {});
    } catch (_) { /* ignore */ }
    next();
  };
}

module.exports = { requestLogMiddleware, visitorMiddleware, clientIp };
