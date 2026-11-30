'use strict';

// Alight Motion activation provider adapter.
// ONLY an officially configured provider (ALIGHT_MOTION_PROVIDER_URL + API key, licensed partner)
// may perform activation. No hardcoded tokens. No subscription manipulation. No Google Play
// purchase-token forgery. No access to other users' accounts. No stolen tokens.
const { env } = require('../config/env');
const { sanitize } = require('../utils/security');

const NOT_CONFIGURED = { configured: false, code: 'not_configured', message: 'Official activation provider is not configured.' };

class ActivationProvider {
  constructor(name = 'base') { this.name = name; }
  isConfigured() { return false; }
  async requestMagicLink() { return notConfigured(); }
  async verify() { return notConfigured(); }
  async activate() { return notConfigured(); }
  async status() { return notConfigured(); }
}

function notConfigured() { return { ok: false, ...NOT_CONFIGURED }; }

class NullActivationProvider extends ActivationProvider {
  constructor() { super('null'); }
}

class OfficialActivationProvider extends ActivationProvider {
  constructor({ baseUrl, apiKey, timeoutMs = 15000 } = {}) {
    super('official');
    this.baseUrl = (baseUrl || '').replace(/\/+$/, '');
    this.apiKey = apiKey || '';
    this.timeoutMs = timeoutMs;
  }

  isConfigured() { return Boolean(this.baseUrl && this.apiKey); }

  async _call(path, payload) {
    if (!this.isConfigured()) return notConfigured();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify(payload),
        signal: controller.signal,
        redirect: 'manual',
      });
      const text = await res.text();
      let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = null; }
      if (!res.ok) return { ok: false, code: 'provider_error', message: `Provider returned ${res.status}.`, providerResponse: sanitize(data) };
      return { ok: true, providerResponse: sanitize(data) };
    } catch (err) {
      const code = err.name === 'AbortError' ? 'provider_timeout' : 'provider_unreachable';
      return { ok: false, code, message: 'Activation provider request failed.' };
    } finally { clearTimeout(timer); }
  }

  async requestMagicLink(email, ctx = {}) { return this._call('/magic-link', { email, ...ctx }); }
  async verify(payload) { return this._call('/verify', payload); }
  async activate(payload) { return this._call('/activate', payload); }
  async status(reference) { return this._call('/status', { reference }); }
}

const nullActivationProvider = new NullActivationProvider();

function getActivationProvider() {
  if (!env.ALIGHT_MOTION_PROVIDER_URL || !env.ALIGHT_MOTION_PROVIDER_API_KEY) return nullActivationProvider;
  return new OfficialActivationProvider({
    baseUrl: env.ALIGHT_MOTION_PROVIDER_URL,
    apiKey: env.ALIGHT_MOTION_PROVIDER_API_KEY,
    timeoutMs: env.DOWNLOADER_PROVIDER_TIMEOUT_MS,
  });
}

function activationProviderStatus() {
  return getActivationProvider().isConfigured()
    ? { configured: true, message: null }
    : { configured: false, message: NOT_CONFIGURED.message };
}

module.exports = { ActivationProvider, NullActivationProvider, OfficialActivationProvider, getActivationProvider, activationProviderStatus, NOT_CONFIGURED };
