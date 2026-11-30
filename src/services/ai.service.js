'use strict';

const { getAiProvider } = require('../adapters/ai.adapter');

const SYSTEM_PROMPT = 'You are AYAKA SYNC assistant. Keep answers concise. You cannot run shell commands, access files, or reveal secrets.';

function aiStatus() {
  const p = getAiProvider();
  return { configured: p.isConfigured(), message: p.isConfigured() ? null : 'Chat AI provider is not configured.' };
}

async function chat(messages) {
  const provider = getAiProvider();
  if (!provider.isConfigured()) return { ok: false, code: 'not_configured', message: 'Chat AI provider is not configured.' };
  // sanitize input messages
  const safe = (Array.isArray(messages) ? messages : []).slice(-20).map((m) => ({
    role: ['user', 'assistant', 'system'].includes(m.role) ? m.role : 'user',
    content: String(m.content || '').slice(0, 4000),
  }));
  return provider.chat({ messages: safe, system: SYSTEM_PROMPT });
}

module.exports = { chat, aiStatus };
