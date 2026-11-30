'use strict';

const { query, withTransaction } = require('../config/database');
const { assertSafePublicUrl, UrlSafetyError } = require('../utils/urlSafety');
const { detectPlatform, allowedHostsForPlatform, allAllowedHosts } = require('../utils/platform');
const { getProvider, providerStatus } = require('./provider.service');
const { sanitize, hashIp } = require('../utils/security');
const { env } = require('../config/env');
const { AppError } = require('../utils/AppError');

const MEDIA_TYPES = ['video', 'audio', 'image', 'slideshow', 'metadata', 'unknown'];

function combinedAllowedHosts(platform) {
  const platformHosts = allowedHostsForPlatform(platform);
  const extra = env.DOWNLOADER_ALLOWED_HOSTS;
  const base = platform === 'other' ? allAllowedHosts() : platformHosts;
  return [...new Set([...base, ...extra])];
}

async function validateSourceUrl(rawUrl, platformHint) {
  const platform = platformHint || detectPlatform(rawUrl);
  const allowedHosts = combinedAllowedHosts(platform);
  let url;
  try {
    url = await assertSafePublicUrl(rawUrl, { allowedHosts });
  } catch (err) {
    if (err instanceof UrlSafetyError) throw AppError.badRequest(err.message, err.code);
    throw err;
  }
  return { url: url.toString(), platform };
}

async function fetchMetadata({ rawUrl, platform, userId, ip }) {
  const { url, platform: detected } = await validateSourceUrl(rawUrl, platform);
  const provider = getProvider(detected);
  const result = await provider.fetchMetadata(url, {});
  // record a lightweight request log row (metadata fetch)
  try {
    await query(
      `INSERT INTO download_requests (user_id, platform, source_url, media_type, status, provider, request_ip_hash, request_meta, completed_at)
       VALUES ($1,$2,$3,'metadata',$4,$5,$6,$7, NOW())`,
      [userId || null, detected, url, result.ok ? 'completed' : (result.error?.code === 'provider_not_configured' ? 'provider_not_configured' : 'failed'),
        provider.name || null, hashIp(ip), JSON.stringify({ kind: 'fetch' })],
    );
  } catch (_) { /* ignore */ }
  return { platform: detected, url, providerConfigured: provider.isConfigured(), ...result };
}

async function requestDownload({ rawUrl, platform, type, quality, userId, ip, serviceSlug }) {
  const { url, platform: detected } = await validateSourceUrl(rawUrl, platform);
  const mediaType = MEDIA_TYPES.includes(type) ? type : 'unknown';
  const provider = getProvider(detected);

  // create request row (pending)
  const created = await query(
    `INSERT INTO download_requests (user_id, platform, source_url, media_type, status, provider, request_ip_hash, request_meta)
     VALUES ($1,$2,$3,$4,'pending',$5,$6,$7) RETURNING *`,
    [userId || null, detected, url, mediaType, provider.name || null, hashIp(ip), JSON.stringify({ quality: quality || null, service: serviceSlug || null })],
  );
  const requestRow = created.rows[0];
  const id = requestRow.id;

  const setStatus = (status, extra = '') => query(`UPDATE download_requests SET status=$1 ${extra} WHERE id=$2`, [status, id]);

  await setStatus('fetching');

  if (!provider.isConfigured()) {
    await query(`UPDATE download_requests SET status='provider_not_configured', error_message=$1, completed_at=NOW() WHERE id=$2`, ['Downloader provider is not configured.', id]);
    await insertHistory({ id, userId, platform: detected, url, mediaType, status: 'provider_not_configured', safe: { message: 'Downloader provider is not configured.' }, result: {} });
    return { id, status: 'provider_not_configured', message: 'Downloader provider is not configured.', platform: detected, providerConfigured: false };
  }

  await setStatus('processing');

  const result = await provider.createDownload(url, { type: mediaType, quality });

  if (!result.ok) {
    const code = result.error?.code || 'provider_error';
    const status = code === 'provider_not_configured' ? 'provider_not_configured' : 'failed';
    await query(`UPDATE download_requests SET status=$1, error_message=$2, completed_at=NOW() WHERE id=$3`, [status, result.error?.message || 'Provider error.', id]);
    await insertHistory({ id, userId, platform: detected, url, mediaType, status, safe: sanitize(result.error || {}), result: {} });
    return { id, status, message: result.error?.message || 'Provider error.', platform: detected, providerConfigured: provider.isConfigured() };
  }

  const safeResult = sanitize(result.data || {});
  await query(`UPDATE download_requests SET status='completed', completed_at=NOW() WHERE id=$1`, [id]);
  await insertHistory({ id, userId, platform: detected, url, mediaType, status: 'completed', safe: safeResult, result: safeResult });
  await bumpDaily(detected);

  return { id, status: 'completed', platform: detected, providerConfigured: provider.isConfigured(), result: safeResult };
}

async function insertHistory({ id, userId, platform, url, mediaType, status, safe, result }) {
  await query(
    `INSERT INTO download_history (download_request_id, user_id, platform, source_url, media_type, status, result, safe_result)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [id, userId || null, platform, url, mediaType, status, JSON.stringify(result || {}), JSON.stringify(safe || {})],
  ).catch(() => {});
}

async function bumpDaily(platform) {
  await query(
    `INSERT INTO daily_statistics (stat_date, downloads, category_usage) VALUES (CURRENT_DATE, 1, jsonb_build_object($1, 1))
     ON CONFLICT (stat_date) DO UPDATE SET downloads = daily_statistics.downloads + 1,
       category_usage = jsonb_set(daily_statistics.category_usage, ARRAY[$1], to_jsonb(COALESCE((daily_statistics.category_usage->>$1)::int,0)+1)), updated_at=NOW()`,
    [platform],
  ).catch(() => {});
}

async function getDownload(id, userId) {
  const r = await query('SELECT * FROM download_requests WHERE id=$1', [id]);
  const row = r.rows[0];
  if (!row) return null;
  if (row.user_id && userId && row.user_id !== userId) return null;
  const hist = await query('SELECT safe_result FROM download_history WHERE download_request_id=$1 ORDER BY created_at DESC LIMIT 1', [id]);
  return { ...row, result: hist.rows[0]?.safe_result || null };
}

async function cancelDownload(id, userId) {
  const r = await query(
    `UPDATE download_requests SET status='cancelled', completed_at=NOW() WHERE id=$1 AND status IN ('pending','fetching','processing') AND ($2::uuid IS NULL OR user_id=$2) RETURNING id`,
    [id, userId || null],
  );
  return r.rowCount > 0;
}

module.exports = { fetchMetadata, requestDownload, getDownload, cancelDownload, validateSourceUrl, providerStatus };
