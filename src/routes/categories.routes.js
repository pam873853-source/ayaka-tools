'use strict';

const { Router } = require('express');
const { AppError } = require('../utils/AppError');
const svc = require('../services/services.service');

const router = Router();

router.get('/', async (_req, res, next) => { try { res.json({ items: await svc.listCategories() }); } catch (e) { next(e); } });

router.get('/:slug', async (req, res, next) => {
  try {
    const cat = await svc.getCategory(req.params.slug);
    if (!cat) throw AppError.notFound('Category not found.');
    const { items } = await svc.listServices({ category: req.params.slug, limit: 200 });
    res.json({ category: cat, services: items });
  } catch (e) { next(e); }
});

module.exports = router;
