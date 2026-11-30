'use strict';

const { query, healthCheck } = require('../config/database');

const RANGE_DAYS = { today: 1, '7d': 7, '30d': 30, all: null };

function rangeToSince(range) {
  const days = RANGE_DAYS[range] ?? RANGE_DAYS['7d'];
  if (days == null) return null;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - (days - 1));
  return d;
}

async function totals(range = 'all') {
  const since = rangeToSince(range);
  const sinceSql = since ? 'WHERE created_at >= $1' : '';
  const params = since ? [since] : [];

  const visitorsSinceSql = since ? 'WHERE created_at >= $1' : '';

  const [
    visitors, visitorsToday, downloads, downloadsToday, apiReq, failed, services, activeServices,
    actAttempts, actSuccess, actFailed, users,
  ] = await Promise.all([
    query(`SELECT COUNT(DISTINCT COALESCE(NULLIF(session_id,''), ip_hash)) AS c FROM visitor_logs ${visitorsSinceSql}`, params),
    query(`SELECT COUNT(DISTINCT COALESCE(NULLIF(session_id,''), ip_hash)) AS c FROM visitor_logs WHERE created_at >= CURRENT_DATE`),
    query(`SELECT COUNT(*) AS c FROM download_history ${sinceSql}`, params),
    query(`SELECT COUNT(*) AS c FROM download_history WHERE created_at >= CURRENT_DATE`),
    query(`SELECT COUNT(*) AS c FROM api_logs ${sinceSql}`, params),
    query(`SELECT COUNT(*) AS c FROM api_logs WHERE status_code >= 400 ${since ? 'AND created_at >= $1' : ''}`, params),
    query(`SELECT COUNT(*) AS c FROM services`),
    query(`SELECT COUNT(*) AS c FROM services WHERE is_active = TRUE`),
    query(`SELECT COUNT(*) AS c FROM activation_requests ${sinceSql}`, params),
    query(`SELECT COUNT(*) AS c FROM activation_requests WHERE status='success' ${since ? 'AND created_at >= $1' : ''}`, params),
    query(`SELECT COUNT(*) AS c FROM activation_requests WHERE status='failed' ${since ? 'AND created_at >= $1' : ''}`, params),
    query(`SELECT COUNT(*) AS c FROM users WHERE account_status='active'`),
  ]);

  return {
    total_visitors: Number(visitors.rows[0].c),
    visitors_today: Number(visitorsToday.rows[0].c),
    total_downloads: Number(downloads.rows[0].c),
    downloads_today: Number(downloadsToday.rows[0].c),
    total_api_requests: Number(apiReq.rows[0].c),
    total_failed_requests: Number(failed.rows[0].c),
    total_services: Number(services.rows[0].c),
    total_active_services: Number(activeServices.rows[0].c),
    total_activation_attempts: Number(actAttempts.rows[0].c),
    total_activation_success: Number(actSuccess.rows[0].c),
    total_activation_failed: Number(actFailed.rows[0].c),
    total_users: Number(users.rows[0].c),
  };
}

const SERIES_SOURCES = {
  downloads: { table: 'download_history', ts: 'created_at' },
  api_requests: { table: 'api_logs', ts: 'created_at' },
  visitors: { table: 'visitor_logs', ts: 'created_at' },
  failed_requests: { table: 'api_logs', ts: 'created_at', extraWhere: 'status_code >= 400' },
};

async function series(metric, range = '7d') {
  const src = SERIES_SOURCES[metric];
  if (!src) return [];
  const since = rangeToSince(range);
  const dataParams = [];
  let where = '';
  const conds = [];
  if (src.extraWhere) conds.push(src.extraWhere);
  // $1 is reserved for the spine; data params start at $2
  if (since) { dataParams.push(since); conds.push(`${src.ts} >= $${dataParams.length + 1}`); }
  if (conds.length) where = `WHERE ${conds.join(' AND ')}`;

  // Build a day spine so days with zero are included.
  const days = RANGE_DAYS[range] ?? 7;
  const spineCount = range === 'today' ? 1 : (days || 30);

  const sql = `
    WITH spine AS (
      SELECT generate_series(
        (CURRENT_DATE - ($1::int - 1) * INTERVAL '1 day')::date,
        CURRENT_DATE::date,
        INTERVAL '1 day'
      )::date AS day
    ),
    data AS (
      SELECT (${src.ts} AT TIME ZONE 'UTC')::date AS day, COUNT(*)::int AS c
      FROM ${src.table}
      ${where}
      GROUP BY 1
    )
    SELECT to_char(spine.day, 'YYYY-MM-DD') AS date, COALESCE(data.c, 0) AS count
    FROM spine LEFT JOIN data ON data.day = spine.day
    ORDER BY spine.day ASC`;

  const r = await query(sql, [spineCount, ...dataParams]);
  return r.rows.map((row) => ({ date: row.date, count: Number(row.count) }));
}

async function categoryUsage(range = 'all') {
  const since = rangeToSince(range);
  const params = since ? [since] : [];
  const r = await query(
    `SELECT platform AS category, COUNT(*)::int AS count FROM download_history ${since ? 'WHERE created_at >= $1' : ''} GROUP BY platform ORDER BY count DESC`,
    params,
  );
  return r.rows;
}

async function categoryCounts() {
  const r = await query(
    `SELECT c.slug, c.name, COUNT(s.id) FILTER (WHERE s.is_active) ::int AS service_count
     FROM categories c LEFT JOIN services s ON s.category_id = c.id
     WHERE c.is_active = TRUE GROUP BY c.slug, c.name, c.sort_order ORDER BY c.sort_order`,
  );
  return r.rows;
}

async function statistics(range = 'all') {
  const [t, cat, usage] = await Promise.all([totals(range), categoryCounts(), categoryUsage(range)]);
  const safeRange = RANGE_DAYS[range] !== undefined ? range : 'all';
  const [downloadsSeries, requestsSeries, visitorsSeries] = await Promise.all([
    series('downloads', safeRange === 'all' ? '30d' : safeRange),
    series('api_requests', safeRange === 'all' ? '30d' : safeRange),
    series('visitors', safeRange === 'all' ? '30d' : safeRange),
  ]);
  const db = await healthCheck();
  return {
    range: safeRange,
    totals: t,
    categories: cat,
    category_usage: usage,
    series: { downloads: downloadsSeries, api_requests: requestsSeries, visitors: visitorsSeries },
    server_status: 'ok',
    database_status: db.status,
    generated_at: new Date().toISOString(),
  };
}

module.exports = { statistics, totals, series, categoryUsage, categoryCounts, rangeToSince };
