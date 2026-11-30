'use strict';

const { Router } = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const { listHistory, deleteHistory, clearHistory } = require('../services/history.service');
const { AppError } = require('../utils/AppError');

const router = Router();

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const result = await listHistory(req.user.id, {
      search: req.query.search ? String(req.query.search).slice(0, 200) : undefined,
      platform: req.query.platform ? String(req.query.platform) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
      type: req.query.type ? String(req.query.type) : undefined,
      page: req.query.page, limit: req.query.limit,
    });
    res.json(result);
  } catch (e) { next(e); }
});

router.delete('/:id', async (req, res, next) => {
  try { res.json({ ok: await deleteHistory(req.params.id, req.user.id) }); } catch (e) { next(e); }
});

router.post('/clear', async (req, res, next) => {
  try { res.json({ ok: true, deleted: await clearHistory(req.user.id) }); } catch (e) { next(e); }
});

module.exports = router;
