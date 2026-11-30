'use strict';

const { Router } = require('express');
const { z } = require('zod');
const { requireAuth } = require('../middleware/auth.middleware');
const { activationLimiter } = require('../middleware/rateLimit.middleware');
const { clientIp } = require('../middleware/requestLog.middleware');
const activation = require('../services/activation.service');
const { AppError } = require('../utils/AppError');

const router = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const magicLinkSchema = z.object({ email: z.string().trim().toLowerCase().regex(EMAIL_RE, 'Invalid email').max(254) });
const verifySchema = z.object({
  email: z.string().trim().toLowerCase().regex(EMAIL_RE, 'Invalid email').max(254),
  token: z.string().trim().min(1).max(4096), // magic link or token (we extract/validate via provider)
  requestId: z.string().uuid().optional(),
});
const activateSchema = z.object({
  email: z.string().trim().toLowerCase().regex(EMAIL_RE, 'Invalid email').max(254),
  authorization: z.string().trim().min(1).max(8192), // official authorization token / flow result
});

function bad(issues) { return AppError.badRequest('Validation failed.', 'validation', issues); }

// Provider status (honest). Success never claimed without provider confirmation.
router.get('/provider', (_req, res) => res.json(activation.activationProviderStatus()));

// Mode 1 — Email Magic Link
router.post('/magic-link', activationLimiter, async (req, res, next) => {
  try {
    const parsed = magicLinkSchema.safeParse(req.body);
    if (!parsed.success) throw bad(parsed.error.issues);
    const result = await activation.requestMagicLink({ email: parsed.data.email, userId: req.user?.id, ip: clientIp(req) });
    res.status(result.ok ? 200 : 202).json(result);
  } catch (e) { next(e); }
});

router.post('/verify', activationLimiter, async (req, res, next) => {
  try {
    const parsed = verifySchema.safeParse(req.body);
    if (!parsed.success) throw bad(parsed.error.issues);
    // token may be a full magic link; we forward to provider for official verification.
    const result = await activation.verify({ ...parsed.data, userId: req.user?.id, ip: clientIp(req) });
    res.json(result);
  } catch (e) { next(e); }
});

// Mode 2 — Premium Activation
router.post('/activate', activationLimiter, async (req, res, next) => {
  try {
    const parsed = activateSchema.safeParse(req.body);
    if (!parsed.success) throw bad(parsed.error.issues);
    const result = await activation.activatePremium({ ...parsed.data, userId: req.user?.id, ip: clientIp(req) });
    res.status(result.ok ? 200 : 202).json(result);
  } catch (e) { next(e); }
});

router.get('/status/:id', async (req, res, next) => {
  try {
    const row = await activation.getActivationStatus(req.params.id, req.user?.id);
    if (!row) throw AppError.notFound('Activation request not found.');
    res.json({ id: row.id, status: row.status, mode: row.mode, provider: row.provider, created_at: row.created_at, updated_at: row.updated_at, completed_at: row.completed_at, error_message: row.error_message });
  } catch (e) { next(e); }
});

router.get('/', requireAuth, async (req, res, next) => {
  try { res.json({ items: await activation.listActivations(req.user.id) }); } catch (e) { next(e); }
});

module.exports = router;
