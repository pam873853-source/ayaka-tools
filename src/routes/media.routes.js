'use strict';

const { Router } = require('express');
const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { env } = require('../config/env');
const { query } = require('../config/database');
const media = require('../services/media.service');
const { convertLimiter } = require('../middleware/rateLimit.middleware');
const { AppError } = require('../utils/AppError');
const { clientIp } = require('../middleware/requestLog.middleware');

const router = Router();

let ready = media.ensureDirs();

const storage = multer.diskStorage({
  destination: async (_req, _file, cb) => { await ready; cb(null, media.uploadsDir()); },
  filename: (_req, file, cb) => { cb(null, `${crypto.randomUUID()}${media.safeExt(file.originalname)}`); },
});

const upload = multer({
  storage,
  limits: { fileSize: env.UPLOAD_MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!media.isAllowedMime(file.mimetype)) return cb(new AppError('Unsupported file type.', { status: 400, code: 'unsupported_mime' }));
    cb(null, true);
  },
});

async function cleanup(filePath) { if (filePath) await fs.unlink(filePath).catch(() => {}); }

async function recordConversion(userId, ip, inputName, outputFormat, status) {
  try {
    const created = await query(
      `INSERT INTO download_requests (user_id, platform, media_type, status, provider, request_ip_hash, request_meta) VALUES ($1,'media-tools','converted',$2,'ffmpeg',$3,$4) RETURNING id`,
      [userId || null, status, null, JSON.stringify({ input: inputName, output: outputFormat })],
    );
    await query(`UPDATE download_requests SET status=$1, completed_at=NOW() WHERE id=$2`, [status, created.rows[0].id]);
    await query(`INSERT INTO download_history (download_request_id, user_id, platform, media_type, status, safe_result) VALUES ($1,$2,'media-tools','converted',$3,$4)`,
      [created.rows[0].id, userId || null, status, JSON.stringify({ format: outputFormat })]);
  } catch (_) { /* ignore */ }
}

// File metadata probe
router.post('/metadata', convertLimiter, upload.single('file'), async (req, res, next) => {
  const uploaded = req.file?.path;
  try {
    await ready;
    if (!req.file) throw AppError.badRequest('No file uploaded.', 'no_file');
    const info = await media.probeUpload(uploaded);
    res.json({ filename: req.file.originalname, bytes: req.file.size, mimetype: req.file.mimetype, ...info });
  } catch (e) { next(e); } finally { await cleanup(uploaded); }
});

// Conversion
router.post('/convert', convertLimiter, upload.single('file'), async (req, res, next) => {
  const uploaded = req.file?.path;
  try {
    await ready;
    if (!req.file) throw AppError.badRequest('No file uploaded.', 'no_file');
    const format = String(req.body?.format || req.body?.target || '').toLowerCase();
    if (!format) throw AppError.badRequest('Target format is required.', 'validation');

    // probe to determine input kind
    let kind = null;
    try { const info = await media.probeMedia(uploaded); kind = info.streams.find((s) => s.type === 'image') ? 'image' : 'media'; } catch { kind = null; }
    const isImageMime = String(req.file.mimetype).startsWith('image/');
    const effectiveKind = isImageMime ? 'image' : kind;

    const job = await media.convert({ inputPath: uploaded, format, kind: effectiveKind });
    await recordConversion(req.user?.id, clientIp(req), req.file.originalname, job.format, 'completed');
    res.status(200).json({ id: job.id, status: job.status, format: job.format, kind: job.kind, bytes: job.bytes, download: job.download, metadata: job.metadata, expires_at: job.expires_at });
  } catch (e) {
    await recordConversion(req.user?.id, clientIp(req), req.file?.originalname, req.body?.format, 'failed').catch(() => {});
    if (e.message === 'converter_unavailable') return next(AppError.notConfigured('Media converter unavailable.', 'converter_unavailable'));
    if (e.message === 'unsupported_format') return next(AppError.badRequest('Unsupported target format.', 'unsupported_format'));
    next(AppError.badRequest('Conversion failed.', 'conversion_failed'));
  } finally { await cleanup(uploaded); }
});

router.get('/convert/:id', (req, res) => {
  const job = media.getJob(req.params.id);
  if (!job) throw AppError.notFound('Conversion not found or expired.');
  res.json({ id: job.id, status: job.status, format: job.format, kind: job.kind, bytes: job.bytes, download: job.download, metadata: job.metadata, expires_at: job.expires_at });
});

router.get('/convert/:id/metadata', async (req, res, next) => {
  try {
    const meta = await media.getJobMetadata(req.params.id);
    if (!meta) throw AppError.notFound('Conversion not found or expired.');
    res.json(meta);
  } catch (e) { next(e); }
});

router.get('/convert/:id/download', async (req, res, next) => {
  try {
    const job = media.getJob(req.params.id);
    if (!job) throw AppError.notFound('Conversion not found or expired.');
    const safeName = `ayaka-sync-${job.id}.${job.format}`;
    res.download(job.outputPath, safeName, (err) => { if (err && !res.headersSent) next(err); });
  } catch (e) { next(e); }
});

// periodic cleanup
setInterval(() => { media.cleanupExpired().catch(() => {}); }, 60000).unref();

module.exports = router;
