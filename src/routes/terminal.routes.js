'use strict';

const { Router } = require('express');
const { query } = require('../config/database');
const { logBus } = require('../services/logging.service');

const router = Router();

// Recent safe logs (display only).
router.get('/logs', async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const filter = req.query.filter ? String(req.query.filter).slice(0, 64) : undefined;
    const memory = logBus.recent(limit, filter);
    // also pull recent persisted api logs (safe fields only)
    let dbLogs = [];
    try {
      const r = await query(
        `SELECT created_at, method, path, status_code FROM api_logs ORDER BY created_at DESC LIMIT $1`, [limit],
      );
      dbLogs = r.rows.map((row) => ({ time: row.created_at, level: row.status_code >= 400 ? 'ERROR' : 'INFO', message: `${row.method} ${row.path} -> ${row.status_code}` }));
    } catch (_) { /* db optional */ }
    res.json({ items: [...memory, ...dbLogs].slice(-limit), streaming: true });
  } catch (e) { next(e); }
});

// Server-Sent Events stream. Display-only. No command execution.
router.get('/stream', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  const send = (entry) => { res.write(`event: log\ndata: ${JSON.stringify(entry)}\n\n`); };

  // initial safe banner + recent buffer
  send({ time: new Date().toISOString(), level: 'INFO', message: 'TERMINAL CONNECTED' });
  for (const e of logBus.recent(50)) send(e);

  const onLog = (entry) => send(entry);
  logBus.on('log', onLog);

  const heartbeat = setInterval(() => { res.write(': ping\n\n'); }, 15000);

  req.on('close', () => { clearInterval(heartbeat); logBus.off('log', onLog); });
});

module.exports = router;
