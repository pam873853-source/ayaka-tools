'use strict';

// Downloader provider adapter. No fake endpoints, no DRM/private bypass.
// A licensed provider is configured via DOWNLOADER_PROVIDER_URL + DOWNLOADER_PROVIDER_API_KEY.
const { env } = require('../config/env');
const { sanitize } = require('../utils/security');

class DownloaderProvider {
  constructor(name = 'base') { this.name = name; }
  isConfigured() { return false; }
  async fetchMetadata() { return providerNotConfigured(); }
  async createDownload() { return providerNotConfigured(); }
}

function providerNotConfigured() {
  return { ok: false, error: { code: 'provider_not_configured', message: 'Downloader provider is not configured.' } };
}

class NullDownloaderProvider extends DownloaderProvider {
  constructor() { super('null'); }
  isConfigured() { return false; }
}

class HttpDownloaderProvider extends DownloaderProvider {
  constructor({ name, baseUrl, apiKey, timeoutMs, platform = null, allowedHosts = [] } = {}) {
    super(name || 'http');
    this.baseUrl = (baseUrl || '').replace(/\/+$/, '');
    this.apiKey = apiKey || '';
    this.timeoutMs = timeoutMs || 15000;
    this.platform = platform;
    this.allowedHosts = allowedHosts;
  }

  isConfigured() { return Boolean(this.baseUrl && this.apiKey); }

  async _call(path, payload) {
    if (!this.isConfigured()) return providerNotConfigured();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({ ...payload, platform: payload.platform || this.platform }),
        signal: controller.signal,
        redirect: 'manual',
      });
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text.slice(0, 2000) }; }
      if (!res.ok) {
        return { ok: false, error: { code: 'provider_error', message: `Provider returned ${res.status}.`, details: sanitize(data) } };
      }
      return { ok: true, data: sanitize(data) };
    } catch (err) {
      const code = err.name === 'AbortError' ? 'provider_timeout' : 'provider_unreachable';
      return { ok: false, error: { code, message: 'Downloader provider request failed.' } };
    } finally {
      clearTimeout(timer);
    }
  }

  async fetchMetadata(url, opts = {}) {
    const r = await this._call('/fetch', { url, ...opts });
    if (!r.ok) return r;
    return { ok: true, metadata: r.data?.metadata ?? r.data, thumbnail: r.data?.thumbnail ?? null, qualities: r.data?.qualities ?? [], data: r.data };
  }

  async createDownload(url, opts = {}) {
    const r = await this._call('/download', { url, ...opts });
    if (!r.ok) return r;
    return { ok: true, data: r.data };
  }
}

function baseProvider(name, platform, allowedHosts) {
  return new HttpDownloaderProvider({
    name,
    baseUrl: env.DOWNLOADER_PROVIDER_URL,
    apiKey: env.DOWNLOADER_PROVIDER_API_KEY,
    timeoutMs: env.DOWNLOADER_PROVIDER_TIMEOUT_MS,
    platform,
    allowedHosts: env.DOWNLOADER_ALLOWED_HOSTS.length ? env.DOWNLOADER_ALLOWED_HOSTS : allowedHosts,
  });
}

module.exports = { DownloaderProvider, NullDownloaderProvider, HttpDownloaderProvider, providerNotConfigured, baseProvider };
