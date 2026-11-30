import { api } from '../api.js';
import { FloatingWindow } from './FloatingWindow.js';
import { esc } from '../views/common.js';

let chatWin = null;
let history = [];

export function openChat() {
  if (chatWin) return chatWin;
  const body = `
    <div class="chat-log" data-log></div>
    <div data-notice class="notice" style="margin:8px 0;font-size:12px;">Checking Chat AI…</div>
    <div class="chat-input"><input data-input placeholder="Type a message..." /><button class="btn btn-primary btn-sm" data-send>Send</button></div>`;
  chatWin = new FloatingWindow({ title: 'Chat AI', content: body, width: 400, height: 480 });
  const log = chatWin.el.querySelector('[data-log]');
  const input = chatWin.el.querySelector('[data-input]');
  const notice = chatWin.el.querySelector('[data-notice]');

  api('/ai/status').then((s) => { notice.textContent = s.configured ? 'Chat AI provider configured.' : s.message; }).catch(() => { notice.textContent = 'Chat AI provider is not configured.'; });

  function addMsg(role, text) { const d = document.createElement('div'); d.className = `chat-msg ${role}`; d.textContent = text; log.appendChild(d); log.scrollTop = log.scrollHeight; }

  async function send() {
    const text = input.value.trim(); if (!text) return;
    input.value = ''; addMsg('user', text); history.push({ role: 'user', content: text });
    try {
      const r = await api('/ai/chat', { method: 'POST', body: { messages: history } });
      if (r.ok) { addMsg('assistant', r.reply || '(no reply)'); history.push({ role: 'assistant', content: r.reply || '' }); }
      else { addMsg('assistant', r.message || 'Chat AI provider is not configured.'); }
    } catch (e) { addMsg('assistant', e.message); }
  }
  chatWin.el.querySelector('[data-send]').addEventListener('click', send);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
  return chatWin;
}
