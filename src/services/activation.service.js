'use strict';

const { query } = require('../config/database');
const { getActivationProvider, activationProviderStatus } = require('../adapters/activation.adapter');
const { hashIp } = require('../utils/security');

const STATUSES = ['idle', 'waiting', 'processing', 'success', 'failed', 'expired'];

async function recordActivation(fields) {
  const r = await query(
    `INSERT INTO activation_requests (user_id, provider, mode, email, status, reference, request_ip_hash, meta, provider_response, error_message, completed_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [fields.user_id || null, fields.provider || 'official', fields.mode, fields.email || null,
      fields.status, fields.reference || null, fields.request_ip_hash || null,
      JSON.stringify(fields.meta || {}), JSON.stringify(fields.provider_response || {}),
      fields.error_message || null, fields.completed_at || null],
  );
  return r.rows[0];
}

async function updateActivation(id, patch) {
  const sets = [];
  const params = [];
  let i = 1;
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'provider_response' || k === 'meta') { sets.push(`${k}=$${i}`); params.push(JSON.stringify(v)); }
    else { sets.push(`${k}=$${i}`); params.push(v); }
    i += 1;
  }
  params.push(id);
  const r = await query(`UPDATE activation_requests SET ${sets.join(',')} WHERE id=$${i} RETURNING *`, params);
  return r.rows[0];
}

// A provider result counts as SUCCESS only if it explicitly confirms.
function providerConfirmedSuccess(result) {
  if (!result || !result.ok) return false;
  const p = result.providerResponse || {};
  const status = String(p.status || p.state || '').toLowerCase();
  return p.confirmed === true || p.success === true || p.activated === true ||
    ['success', 'activated', 'confirmed', 'completed'].includes(status);
}

function providerSaysExpired(result) {
  const p = result?.providerResponse || {};
  const status = String(p.status || p.state || '').toLowerCase();
  return status === 'expired' || p.expired === true;
}

// ---- Mode 1: Email Magic Link ----
async function requestMagicLink({ email, userId, ip }) {
  const provider = getActivationProvider();
  const providerInfo = activationProviderStatus();
  const rec = await recordActivation({
    user_id: userId || null, provider: provider.name, mode: 'magic_link', email,
    status: providerInfo.configured ? 'waiting' : 'failed', request_ip_hash: hashIp(ip),
    error_message: providerInfo.configured ? null : providerInfo.message,
  });

  if (!providerInfo.configured) {
    return { ok: false, status: 'failed', code: 'not_configured', message: providerInfo.message, requestId: rec.id, provider: providerInfo };
  }

  const result = await provider.requestMagicLink(email, { requestId: rec.id });
  if (!result.ok) {
    await updateActivation(rec.id, { status: 'failed', error_message: result.message || 'Provider error.', provider_response: result.providerResponse || {} });
    return { ok: false, status: 'failed', code: result.code || 'provider_error', message: result.message || 'Provider error.', requestId: rec.id };
  }
  await updateActivation(rec.id, { status: 'waiting', provider_response: result.providerResponse || {} });
  return { ok: true, status: 'waiting', requestId: rec.id };
}

// Verify magic link / token via official provider. Never trusts client claims.
async function verify({ email, token, requestId, userId, ip }) {
  const provider = getActivationProvider();
  const providerInfo = activationProviderStatus();

  if (requestId) {
    const own = await query('SELECT id FROM activation_requests WHERE id=$1', [requestId]);
    if (!own.rows[0]) return { ok: false, status: 'failed', code: 'not_found', message: 'Activation request not found.' };
  }

  if (!providerInfo.configured) {
    if (requestId) await updateActivation(requestId, { status: 'failed', error_message: providerInfo.message });
    return { ok: false, status: 'failed', code: 'not_configured', message: providerInfo.message };
  }

  if (requestId) await updateActivation(requestId, { status: 'processing' });

  const result = await provider.verify({ email, token, requestId });
  let status = 'failed';
  if (providerSaysExpired(result)) status = 'expired';
  else if (result.ok && providerConfirmedSuccess(result)) status = 'success';
  else if (result.ok) status = 'processing'; // provider accepted; awaiting final confirmation

  const target = requestId || (await recordActivation({ user_id: userId || null, provider: provider.name, mode: 'magic_link', email, status, request_ip_hash: hashIp(ip), provider_response: result.providerResponse || {}, reference: result.providerResponse?.reference || null })).id;
  if (requestId) await updateActivation(requestId, { status, provider_response: result.providerResponse || {}, error_message: result.ok ? null : (result.message || 'Verification failed.'), completed_at: ['success', 'failed', 'expired'].includes(status) ? new Date() : null });

  return { ok: result.ok && (status === 'success' || status === 'processing'), status, requestId: target, message: result.message || null };
}

// ---- Mode 2: Premium Activation ----
async function activatePremium({ email, authorization, userId, ip }) {
  const provider = getActivationProvider();
  const providerInfo = activationProviderStatus();

  const rec = await recordActivation({
    user_id: userId || null, provider: provider.name, mode: 'premium_activation', email,
    status: providerInfo.configured ? 'processing' : 'failed', request_ip_hash: hashIp(ip),
    error_message: providerInfo.configured ? null : providerInfo.message,
  });

  if (!providerInfo.configured) {
    return { ok: false, status: 'failed', code: 'not_configured', message: providerInfo.message, requestId: rec.id, provider: providerInfo };
  }

  const result = await provider.activate({ email, authorization, requestId: rec.id });
  let status = 'failed';
  if (providerSaysExpired(result)) status = 'expired';
  else if (result.ok && providerConfirmedSuccess(result)) status = 'success';
  else if (result.ok) status = 'processing';

  await updateActivation(rec.id, { status, provider_response: result.providerResponse || {}, error_message: result.ok ? null : (result.message || 'Activation failed.'), completed_at: ['success', 'failed', 'expired'].includes(status) ? new Date() : null });

  // Success ONLY after backend receives valid confirmation from provider.
  return { ok: status === 'success', status, requestId: rec.id, message: result.message || null };
}

async function getActivationStatus(id, userId) {
  const r = await query('SELECT * FROM activation_requests WHERE id=$1', [id]);
  const row = r.rows[0];
  if (!row) return null;
  if (row.user_id && userId && row.user_id !== userId) return null; // authorization
  return row;
}

async function listActivations(userId) {
  const r = await query('SELECT * FROM activation_requests WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100', [userId]);
  return r.rows;
}

module.exports = { requestMagicLink, verify, activatePremium, getActivationStatus, listActivations, activationProviderStatus, STATUSES };
