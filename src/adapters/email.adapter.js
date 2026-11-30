'use strict';

// Email provider adapter. Only sends when a real provider is configured. Never logs secrets.
const { env } = require('../config/env');

class EmailProvider {
  constructor() { this.name = 'base'; }
  isConfigured() { return false; }
  async send() { return { ok: false, code: 'not_configured', message: 'Email provider is not configured.' }; }
}

class HttpEmailProvider extends EmailProvider {
  constructor({ baseUrl, apiKey, from } = {}) { super(); this.name = 'http'; this.baseUrl = (baseUrl || '').replace(/\/+$/, ''); this.apiKey = apiKey || ''; this.from = from || 'no-reply@ayakasync.local'; }
  isConfigured() { return Boolean(this.baseUrl && this.apiKey); }
  async send({ to, subject, text, html }) {
    if (!this.isConfigured()) return { ok: false, code: 'not_configured', message: 'Email provider is not configured.' };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(`${this.baseUrl}/send`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({ to, subject, text, html, from: this.from }),
        signal: controller.signal, redirect: 'manual',
      });
      if (!res.ok) return { ok: false, code: 'provider_error', message: `Email provider returned ${res.status}.` };
      return { ok: true };
    } catch (err) {
      return { ok: false, code: err.name === 'AbortError' ? 'provider_timeout' : 'provider_unreachable', message: 'Email provider request failed.' };
    } finally { clearTimeout(timer); }
  }
}

class NullEmailProvider extends EmailProvider { constructor() { super(); this.name = 'null'; } }

const nullEmail = new NullEmailProvider();

function getEmailProvider() {
  if (!env.EMAIL_PROVIDER_URL || !env.EMAIL_PROVIDER_API_KEY) return nullEmail;
  return new HttpEmailProvider({ baseUrl: env.EMAIL_PROVIDER_URL, apiKey: env.EMAIL_PROVIDER_API_KEY, from: env.EMAIL_FROM });
}

module.exports = { EmailProvider, HttpEmailProvider, NullEmailProvider, getEmailProvider };
