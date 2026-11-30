'use strict';

const fs = require('fs');
const path = require('path');
const { getPool, close } = require('../config/database');

async function migrate() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  const pool = getPool();
  await pool.query(sql);
  // eslint-disable-next-line no-console
  console.log('[migrate] schema applied');
}

if (require.main === module) {
  migrate().then(() => close()).catch((e) => { console.error('[migrate] failed:', e.message); process.exitCode = 1; });
}

module.exports = { migrate };
