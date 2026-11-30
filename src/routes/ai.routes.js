'use strict';

const { Router } = require('express');
const { z } = require('zod');
const { aiLimiter } = require('../middleware/rateLimit.middleware');
const { chat, aiStatus } = require('../services/ai.service');
const { AppError } = require('../utils/AppError');

const router = Router();

router.get('/status', (_req, res) => res.json(aiStatus()));

const chatSchema = z.object({
  messages: z.array(z.object({ role: z.string(), content: z.string() })).min(1).max(50),
  message: z.string().optional(),
});

router.post('/chat', aiLimiter, async (req, res, next) => {
  try {
    let messages;
    if (req.body?.messages) messages = req.body.messages;
    else if (req.body?.message) messages = [{ role: 'user', content: String(req.body.message) }];
    const parsed = chatSchema.safeParse({ messages: messages || [], message: req.body?.message });
    if (!parsed.success || !messages || messages.length === 0) throw AppError.badRequest('Validation failed.', 'validation');
    const result = await chat(messages);
    res.status(result.ok ? 200 : 202).json(result);
  } catch (e) { next(e); }
});

module.exports = router;
