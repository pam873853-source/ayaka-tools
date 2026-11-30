'use strict';

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);

const { env } = require('./config/env');
const { getPool } = require('./config/database');
const { globalLimiter } = require('./middleware/rateLimit.middleware');
const { errorMiddleware, notFoundMiddleware } = require('./middleware/error.middleware');
const { attachUser } = require('./middleware/auth.middleware');
const { csrfProtection } = require('./middleware/csrf.middleware');
const { requestLogMiddleware, visitorMiddleware } = require('./middleware/requestLog.middleware');
const { logBus } = require('./services/logging.service');

const authRoutes = require('./routes/auth.routes');
const servicesRoutes = require('./routes/services.routes');
const categoriesRoutes = require('./routes/categories.routes');
const downloadRoutes = require('./routes/download.routes');
const statisticsRoutes = require('./routes/statistics.routes');
const historyRoutes = require('./routes/history.routes');
const activationRoutes = require('./routes/activation.routes');
const terminalRoutes = require('./routes/terminal.routes');
const mediaRoutes = require('./routes/media.routes');
const settingsRoutes = require('./routes/settings.routes');
const aiRoutes = require('./routes/ai.routes');
const systemRoutes = require('./routes/system.routes');

const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

function cookieSecure() {
  if (env.COOKIE_SECURE === 'true') return true;
  if (env.COOKIE_SECURE === 'false') return false;
  return 'auto'; // secure when req.secure (HTTPS)
}

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers. CSP: self only. SSE + same-origin fetch ok.
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  }));

  app.use(cors({ origin: env.APP_URL, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  // PostgreSQL-backed session store. Secure cookie, HttpOnly, SameSite.
  app.use(session({
    name: 'ayaka.sid',
    secret: env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    rolling: false,
    store: new PgSession({
      pool: getPool(),
      tableName: 'sessions',
      createTableIfMissing: false,
      pruneSessionInterval: 60 * 15,
    }),
    cookie: {
      httpOnly: true,
      secure: cookieSecure(),
      sameSite: 'lax',
      maxAge: env.SESSION_MAX_AGE_MS,
      path: '/',
    },
  }));

  // real-time safe log bus banner
  logBus.emitLog('INFO', 'AYAKA SYNC SERVER INITIALIZED');

  const api = express.Router();
  api.use(globalLimiter);
  api.use(requestLogMiddleware(logBus));
  api.use(visitorMiddleware());
  api.use(attachUser);
  api.use(csrfProtection); // CSRF for state-changing methods

  api.get('/', (_req, res) => res.json({
    name: 'AYAKA SYNC', tagline: 'One Sync. All Media.', version: '1.0.0', docs: '/docs',
    endpoints: ['/api/v1/services', '/api/v1/categories', '/api/v1/download', '/api/v1/statistics', '/api/v1/history', '/api/v1/activation', '/api/v1/health'],
  }));

  api.use('/auth', authRoutes);
  api.use('/services', servicesRoutes);
  api.use('/categories', categoriesRoutes);
  api.use('', downloadRoutes);           // /fetch /download /download/:id /detect /provider
  api.use('/statistics', statisticsRoutes);
  api.use('/history', historyRoutes);
  api.use('/activation', activationRoutes);
  api.use('/terminal', terminalRoutes);
  api.use('', mediaRoutes);              // /convert /metadata /convert/:id ...
  api.use('/settings', settingsRoutes);
  api.use('/ai', aiRoutes);
  api.use('', systemRoutes);             // /health /activity /cdn

  api.use((req, res, next) => { next(require('./utils/AppError').notFound(`Route not found: ${req.originalUrl}`)); });

  app.use('/api/v1', api);

  // static frontend
  app.use(express.static(PUBLIC_DIR, { maxAge: env.isProduction ? '1h' : 0, index: false }));

  // SPA fallback for client-side routing (non-API GET)
  app.get(/^(?!\/api\/).*/, (_req, res) => { res.sendFile(path.join(PUBLIC_DIR, 'index.html')); });

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}

module.exports = { createApp };
