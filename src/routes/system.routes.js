'use strict';

const { Router } = require('express');
const { recentActivity } = require('../services/history.service');
const { healthCheck } = require('../config/database');
const { providerStatus } = require('../services/provider.service');
const { activationProviderStatus } = require('../services/activation.service');
const { aiStatus } = require('../services/ai.service');
const { emailConfigured } = require('../services/email.service');
const { ffmpegAvailable } = require('../services/media.service');

const router = Router();

router.get('/health', async (_req, res, next) => {
  try {
    const db = await healthCheck();
    res.json({
      status: db.ok ? 'ok' : 'degraded',
      server: 'ok',
      api: 'ok',
      database: db.status,
      database_ok: db.ok,
      providers: {
        downloader: providerStatus(),
        activation: activationProviderStatus(),
        ai: aiStatus(),
        email: { configured: emailConfigured() },
        converter: { configured: ffmpegAvailable() },
      },
      uptime_seconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  } catch (e) { next(e); }
});

router.get('/activity', async (req, res, next) => {
  try { res.json(await recentActivity(Number(req.query.limit) || 10)); } catch (e) { next(e); }
});

// CDN / artifact info
router.get('/cdn', async (_req, res, next) => {
  try {
    const { query } = require('../config/database');
    const { env } = require('../config/env');
    const recent = await query(
      `SELECT id, platform, media_type, status, safe_result, created_at FROM download_history WHERE status='completed' ORDER BY created_at DESC LIMIT 50`,
    );
    const conversions = await query(`SELECT COUNT(*)::int AS c FROM download_history WHERE platform='media-tools'`);
    res.json({
      storage: env.OBJECT_STORAGE_URL ? 'object_storage' : 'local_temp',
      cdn_base_url: env.CDN_BASE_URL || null,
      object_storage_configured: Boolean(env.OBJECT_STORAGE_URL && env.OBJECT_STORAGE_API_KEY),
      expiry_ms: Number(process.env.CONVERSION_TTL_MS || 3600000),
      note: 'Media artifacts are not stored in the database; large media uses temp storage/object storage with expiry.',
      recent_artifacts: recent.rows,
      conversion_count: conversions.rows[0].c,
    });
  } catch (e) { next(e); }
});

module.exports = router;
