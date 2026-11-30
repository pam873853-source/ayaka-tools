'use strict';

const { env } = require('./config/env');
const { createApp } = require('./app');
const { healthCheck, close } = require('./config/database');
const { migrate } = require('./database/migrate');
const { seed } = require('./database/seed');
const { logBus } = require('./services/logging.service');

async function main() {
  if (!env.DATABASE_URL) {
    console.error('[ayaka-sync] DATABASE_URL is not set. Configure Neon PostgreSQL in .env. See .env.example.');
  }

  // Connectivity check + optional migration/seed.
  const db = await healthCheck();
  logBus.emitLog('DB', db.ok ? 'DATABASE CONNECTED' : `DATABASE ${db.status.toUpperCase()}`);
  if (!db.ok) {
    console.error(`[ayaka-sync] Database not ready: ${db.status}. Run "npm run setup" with a valid DATABASE_URL.`);
  } else if (env.AUTO_MIGRATE) {
    await migrate().catch((e) => console.error('[migrate]', e.message));
    await seed().catch((e) => console.error('[seed]', e.message));
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logBus.emitLog('INFO', `API ROUTER READY on :${env.PORT}`);
    console.log(`[ayaka-sync] AYAKA SYNC listening on http://localhost:${env.PORT}`);
    console.log(`[ayaka-sync] APP_URL=${env.APP_URL}`);
  });

  const shutdown = async (sig) => {
    console.log(`\n[ayaka-sync] ${sig} received, shutting down...`);
    server.close(async () => { await close().catch(() => {}); process.exit(0); });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((e) => { console.error('[ayaka-sync] fatal:', e.message); process.exit(1); });
