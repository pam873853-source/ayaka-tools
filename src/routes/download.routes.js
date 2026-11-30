'use strict';

const { Router } = require('express');
const { z } = require('zod');
const downloader = require('../services/downloader.service');
const { clientIp } = require('../middleware/requestLog.middleware');
const { downloadLimiter } = require('../middleware/rateLimit.middleware');
const { AppError } = require('../utils/AppError');
const { detectPlatform } = require('../utils/platform');

const router = Router();

const fetchSchema = z.object({
  url: z.string().min(1).max(2048),
  platform: z.string().max(32).optional(),
});

const downloadSchema = z.object({
  url: z.string().min(1).max(2048),
  platform: z.string().max(32).optional(),
  type: z.enum(['video', 'audio', 'image', 'slideshow', 'metadata']).optional(),
  quality: z.string().max(64).optional(),
  service: z.string().max(64).optional(),
});

function badRequest(issues) { return AppError.badRequest('Validation failed.', 'validation', issues); }

// Platform detection (no network)
router.post('/detect', (req, res) => {
  const url = req.body?.url;
  if (!url || typeof url !== 'string') throw AppError.badRequest('url is required.', 'validation');
  res.json({ platform: detectPlatform(url) });
});

// Fetch metadata (real provider; provider_not_configured otherwise)
router.post('/fetch', downloadLimiter, async (req, res, next) => {
  try {
    const parsed = fetchSchema.safeParse(req.body);
    if (!parsed.success) throw badRequest(parsed.error.issues);
    const result = await downloader.fetchMetadata({
      rawUrl: parsed.data.url, platform: parsed.data.platform,
      userId: req.user?.id, ip: clientIp(req),
    });
    res.json(result);
  } catch (e) { next(e); }
});

// Create a download request (real provider; provider_not_configured otherwise)
router.post('/download', downloadLimiter, async (req, res, next) => {
  try {
    const parsed = downloadSchema.safeParse(req.body);
    if (!parsed.success) throw badRequest(parsed.error.issues);
    const result = await downloader.requestDownload({
      rawUrl: parsed.data.url, platform: parsed.data.platform, type: parsed.data.type, quality: parsed.data.quality,
      userId: req.user?.id, ip: clientIp(req), serviceSlug: parsed.data.service,
    });
    res.status(result.status === 'completed' ? 200 : 202).json(result);
  } catch (e) { next(e); }
});

router.get('/download/:id', async (req, res, next) => {
  try {
    const row = await downloader.getDownload(req.params.id, req.user?.id);
    if (!row) throw AppError.notFound('Download not found.');
    res.json(row);
  } catch (e) { next(e); }
});

router.delete('/download/:id', async (req, res, next) => {
  try {
    const ok = await downloader.cancelDownload(req.params.id, req.user?.id);
    res.json({ ok });
  } catch (e) { next(e); }
});

router.get('/provider', (_req, res) => res.json(downloader.providerStatus()));

module.exports = router;
