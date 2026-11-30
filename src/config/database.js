'use strict';

const { Pool } = require('pg');
const { env } = require('./env');

let pool = null;

function getPool() {
  if (pool) return pool;
  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not configured.');
  }
  const connectionString = env.DATABASE_URL;
  const wantsSsl =
    /sslmode=(require|verify-ca|verify-full)/i.test(connectionString) ||
    /\.neon\.tech/i.test(connectionString) ||
    env.isProduction;

  pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    statement_timeout: env.DB_STATEMENT_TIMEOUT_MS,
    query_timeout: env.DB_STATEMENT_TIMEOUT_MS,
    ssl: wantsSsl ? { rejectUnauthorized: false } : undefined,
  });

  pool.on('error', (err) => {
    // Never log connection string or secrets.
    // eslint-disable-next-line no-console
    console.error('[db] idle client error:', err.message);
  });

  return pool;
}

async function query(text, params) {
  const p = getPool();
  return p.query(text, params);
}

async function withTransaction(fn) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
    throw err;
  } finally {
    client.release();
  }
}

async function healthCheck() {
  try {
    if (!env.DATABASE_URL) return { ok: false, status: 'not_configured' };
    const res = await query('SELECT 1 AS ok');
    return { ok: res.rows[0]?.ok === 1, status: 'connected' };
  } catch (err) {
    return { ok: false, status: 'error', message: 'database unreachable' };
  }
}

async function close() {
  if (pool) { await pool.end(); pool = null; }
}

module.exports = { getPool, query, withTransaction, healthCheck, close };
