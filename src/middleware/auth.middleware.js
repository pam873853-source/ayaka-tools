'use strict';

const { query } = require('../config/database');

async function loadUser(userId) {
  const r = await query(`SELECT * FROM users WHERE id=$1 AND account_status='active'`, [userId]);
  return r.rows[0] || null;
}

// Attach req.user if a valid session exists. Never trusts client-sent identity.
async function attachUser(req, _res, next) {
  try {
    const userId = req.session?.userId;
    if (userId) req.user = await loadUser(userId);
  } catch (_) { req.user = null; }
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: { code: 'unauthorized', message: 'Authentication required.' } });
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: { code: 'unauthorized', message: 'Authentication required.' } });
  if (req.user.role !== 'admin') return res.status(403).json({ error: { code: 'forbidden', message: 'Admin role required.' } });
  next();
}

module.exports = { attachUser, requireAuth, requireAdmin, loadUser };
