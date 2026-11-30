'use strict';

const { Router } = require('express');
const { statistics, series, categoryUsage } = require('../services/statistics.service');
const { healthCheck } = require('../config/database');
const { providerStatus } = require('../services/provider.service');
const { activationProviderStatus } = require('../services/activation.service');
const { aiStatus } = require('../services/ai.service');
const { emailConfigured } = require('../services/email.service');
const { ffmpegAvailable } = require('../services/media.service');

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const range = String(req.query.range || 'all');
    res.json(await statistics(range));
  } catch (e) { next(e); }
});

router.get('/overview', async (req, res, next) => {
  try { res.json(await statistics(String(req.query.range || 'all'))); } catch (e) { next(e); }
});

router.get('/timeseries', async (req, res, next) => {
  try {
    const metric = String(req.query.metric || 'downloads');
    const range = String(req.query.range || '7d');
    res.json({ metric, range, series: await series(metric, range) });
  } catch (e) { next(e); }
});

router.get('/categories', async (req, res, next) => {
  try { res.json({ items: await categoryUsage(String(req.query.range || 'all')) }); } catch (e) { next(e); }
});

module.exports = router;
