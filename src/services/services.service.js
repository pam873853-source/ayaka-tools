'use strict';

const { query } = require('../config/database');

async function listCategories() {
  const r = await query(
    `SELECT c.*, COUNT(s.id) FILTER (WHERE s.is_active)::int AS service_count
     FROM categories c LEFT JOIN services s ON s.category_id = c.id
     WHERE c.is_active = TRUE GROUP BY c.id ORDER BY c.sort_order, c.name`,
  );
  return r.rows;
}

async function getCategory(slug) {
  const r = await query(`SELECT * FROM categories WHERE slug=$1 AND is_active=TRUE`, [slug]);
  return r.rows[0] || null;
}

async function listServices({ category, search, method, page = 1, limit = 50, activeOnly = true }) {
  const conds = [];
  const params = [];
  let i = 1;
  if (activeOnly) conds.push('s.is_active = TRUE');
  if (category && category !== 'all') { conds.push(`c.slug = $${i}`); params.push(category); i += 1; }
  if (method) { conds.push(`s.method = $${i}`); params.push(method.toUpperCase()); i += 1; }
  if (search) {
    conds.push(`(s.name ILIKE $${i} OR s.slug ILIKE $${i} OR s.description ILIKE $${i} OR s.endpoint ILIKE $${i} OR c.name ILIKE $${i} OR c.slug ILIKE $${i})`);
    params.push(`%${search}%`); i += 1;
  }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const safePage = Math.max(Number(page) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const base = `FROM services s JOIN categories c ON c.id = s.category_id ${where}`;
  const [rows, count] = await Promise.all([
    query(`SELECT s.*, c.slug AS category_slug, c.name AS category_name, c.icon AS category_icon ${base} ORDER BY c.sort_order, s.name LIMIT ${safeLimit} OFFSET ${offset}`, params),
    query(`SELECT COUNT(*)::int AS c ${base}`, params),
  ]);
  return { items: rows.rows, total: count.rows[0].c, page: safePage, limit: safeLimit, pages: Math.ceil(count.rows[0].c / safeLimit) };
}

async function getService(slug) {
  const r = await query(
    `SELECT s.*, c.slug AS category_slug, c.name AS category_name, c.icon AS category_icon
     FROM services s JOIN categories c ON c.id = s.category_id WHERE s.slug=$1 AND s.is_active=TRUE`,
    [slug],
  );
  return r.rows[0] || null;
}

module.exports = { listCategories, getCategory, listServices, getService };
