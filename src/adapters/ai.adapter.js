'use strict';

// Chat AI provider adapter. Not claimed as active unless a real provider is configured.
const { env } = require('../config/env');

class AiProvider {
  constructor() { this.name = 'base'; }
  isConfigured() { return false; }
  async chat() { return { ok: false, code: 'not_configured', message: 'Chat AI provider is not configured.' }; }
}

class HttpAiProvider extends AiProvider {
  constructor({ baseUrl, apiKey, model } = {}) { super(); this.name = 'http'; this.baseUrl = (baseUrl || '').replace(/\/+$/, ''); this.apiKey = apiKey || ''; this.model = model || ''; }
  isConfigured() { return Boolean(this.baseUrl && this.apiKey); }
  async chat({ messages, system }) {
    if (!this.isConfigured()) return { ok: false, code: 'not_configured', message: 'Chat AI provider is not configured.' };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const res = await fetch(`${this.baseUrl}/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({ model: this.model, messages, system }),
        signal: controller.signal, redirect: 'manual',
      });
      const text = await res.text();
      let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = { text }; }
      if (!res.ok) return { ok: false, code: 'provider_error', message: `AI provider returned ${res.status}.` };
      return { ok: true, reply: data?.reply ?? data?.message ?? data?.text ?? '', data };
    } catch (err) {
      return { ok: false, code: err.name === 'AbortError' ? 'provider_timeout' : 'provider_unreachable', message: 'AI provider request failed.' };
    } finally { clearTimeout(timer); }
  }
}

class NullAiProvider extends AiProvider { constructor() { super(); this.name = 'null'; } }
const nullAi = new NullAiProvider();

function getAiProvider() {
  if (!env.AI_PROVIDER_URL || !env.AI_PROVIDER_API_KEY) return nullAi;
  return new HttpAiProvider({ baseUrl: env.AI_PROVIDER_URL, apiKey: env.AI_PROVIDER_API_KEY, model: env.AI_PROVIDER_MODEL });
}

module.exports = { AiProvider, HttpAiProvider, NullAiProvider, getAiProvider };
