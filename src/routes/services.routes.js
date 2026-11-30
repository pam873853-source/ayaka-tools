'use strict';

const { Router } = require('express');
const { AppError } = require('../utils/AppError');
const svc = require('../services/services.service');

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const { category, search, method, page, limit } = req.query;
    const result = await svc.listServices({
      category: category ? String(category) : undefined,
      search: search ? String(search).slice(0, 200) : undefined,
      method: method ? String(method) : undefined,
      page, limit,
    });
    res.json(result);
  } catch (e) { next(e); }
});

router.get('/:slug', async (req, res, next) => {
  try {
    const service = await svc.getService(req.params.slug);
    if (!service) throw AppError.notFound('Service not found.');
    res.json(service);
  } catch (e) { next(e); }
});

module.exports = router;
