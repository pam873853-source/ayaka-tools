'use strict';

const { Router } = require('express');
const { query } = require('../config/database');
const { env } = require('../config/env');
const { requireAdmin } = require('../middleware/auth.middleware');

const router = Router();

// Public, safe subset of system settings.
const PUBLIC_KEYS = ['site_name', 'tagline', 'support_email', 'maintenance_mode', 'cdn_base_url', 'download_ttl_ms', 'official_activation_provider'];

router.get('/', async (_req, res, next) => {
  try {
    const r = await query(`SELECT key, value, description FROM system_settings WHERE key = ANY($1)`, [PUBLIC_KEYS]);
    const out = {};
    for (const row of r.rows) out[row.key] = row.value;
    res.json({
      settings: out,
      app: { name: 'AYAKA SYNC', tagline: 'One Sync. All Media.', url: env.APP_URL },
      runtime: { node: process.version, uptime_seconds: Math.round(process.uptime()) },
    });
  } catch (e) { next(e); }
});

router.get('/:key', async (req, res, next) => {
  try {
    if (!PUBLIC_KEYS.includes(req.params.key)) return next(require('../utils/AppError').notFound('Setting not found.'));
    const r = await query(`SELECT key, value, description FROM system_settings WHERE key=$1`, [req.params.key]);
    if (!r.rows[0]) return next(require('../utils/AppError').notFound('Setting not found.'));
    res.json(r.rows[0]);
  } catch (e) { next(e); }
});

router.put('/:key', requireAdmin, async (req, res, next) => {
  try {
    const r = await query(
      `INSERT INTO system_settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=NOW() RETURNING *`,
      [req.params.key, JSON.stringify(req.body?.value ?? req.body ?? {})],
    );
    res.json(r.rows[0]);
  } catch (e) { next(e); }
});

module.exports = router;
