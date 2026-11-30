'use strict';

const { query } = require('../config/database');

async function listHistory(userId, { search, platform, status, type, page = 1, limit = 20 }) {
  const conds = ['user_id = $1'];
  const params = [userId];
  let i = params.length + 1;

  if (search) { conds.push(`(source_url ILIKE $${i} OR platform ILIKE $${i})`); params.push(`%${search}%`); i += 1; }
  if (platform) { conds.push(`platform = $${i}`); params.push(platform); i += 1; }
  if (status) { conds.push(`status = $${i}`); params.push(status); i += 1; }
  if (type) { conds.push(`media_type = $${i}`); params.push(type); i += 1; }

  const where = `WHERE ${conds.join(' AND ')}`;
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const [rows, count] = await Promise.all([
    query(`SELECT * FROM download_history ${where} ORDER BY created_at DESC LIMIT ${safeLimit} OFFSET ${offset}`, params),
    query(`SELECT COUNT(*)::int AS c FROM download_history ${where}`, params),
  ]);

  return { items: rows.rows, total: count.rows[0].c, page: safePage, limit: safeLimit, pages: Math.ceil(count.rows[0].c / safeLimit) };
}

async function deleteHistory(id, userId) {
  const r = await query(`DELETE FROM download_history WHERE id=$1 AND user_id=$2`, [id, userId]);
  return r.rowCount > 0;
}

async function clearHistory(userId) {
  const r = await query(`DELETE FROM download_history WHERE user_id=$1`, [userId]);
  return r.rowCount;
}

async function recentActivity(limit = 10) {
  const safe = Math.min(Number(limit) || 10, 50);
  const [recentDownloads, recentRequests, serviceActivity, userActivity] = await Promise.all([
    query(`SELECT platform, source_url, media_type, status, created_at FROM download_history ORDER BY created_at DESC LIMIT $1`, [safe]),
    query(`SELECT method, path, status_code, created_at FROM api_logs ORDER BY created_at DESC LIMIT $1`, [safe]),
    query(`SELECT platform, status, created_at FROM download_requests ORDER BY created_at DESC LIMIT $1`, [safe]),
    query(`SELECT username, created_at FROM users ORDER BY created_at DESC LIMIT $1`, [safe]),
  ]);
  return {
    recent_downloads: recentDownloads.rows,
    recent_requests: recentRequests.rows,
    service_activity: serviceActivity.rows,
    user_activity: userActivity.rows.map((u) => ({ username: u.username, joined_at: u.created_at })),
  };
}

module.exports = { listHistory, deleteHistory, clearHistory, recentActivity };
