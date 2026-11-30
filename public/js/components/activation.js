import { api } from '../api.js';
import { esc } from '../views/common.js';
import { FloatingWindow } from './FloatingWindow.js';
import { icons } from '../icons.js';

const STATUSES = ['idle', 'waiting', 'processing', 'success', 'failed', 'expired'];

export function activationPanel() {
  const el = document.createElement('div');
  el.className = 'activation-panel';
  el.innerHTML = `
    <div class="act-header" style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
      <span class="nav-icon">${icons.alight}</span>
      <div><h3 style="margin:0;">Alight Motion Premium Activation</h3>
      <p class="muted" style="margin:0;font-size:13px;">Activation uses official providers only. No subscription manipulation.</p></div>
    </div>
    <div class="act-status" data-status style="margin-bottom:10px;"><span class="spinner" style="display:none"></span><span data-status-text>Idle</span></div>
    <div class="progress" style="margin-bottom:12px;"><div data-bar></div></div>
    <div class="notice" data-provider style="margin-bottom:12px;">Checking provider…</div>

    <div class="activation-modes">
      <button class="tab active" data-mode="magic">Mode 1 — Email Magic Link</button>
      <button class="tab" data-mode="premium">Mode 2 — Premium Activation</button>
    </div>

    <div data-pane="magic">
      <div class="field"><label>Email</label><input type="email" data-email placeholder="you@example.com" /></div>
      <div class="input-row"><button class="btn btn-primary btn-sm" data-send>Send Magic Link</button><span class="muted" data-msg></span></div>
      <div class="field" style="margin-top:12px;"><label>Magic Link or Token</label><input data-token placeholder="Paste magic link or token" /></div>
      <button class="btn btn-sm" data-verify>Verify</button>
    </div>

    <div data-pane="premium" hidden>
      <div class="field"><label>Email account</label><input type="email" data-p-email placeholder="you@example.com" /></div>
      <div class="field"><label>Activation token / authorization</label><input data-auth placeholder="Official authorization token or flow result" /></div>
      <button class="btn btn-primary btn-sm" data-activate>Activate</button>
      <span class="muted" data-p-msg></span>
    </div>

    <div data-result style="margin-top:12px;"></div>`;

  const setStatus = (s) => {
    el.querySelector('[data-status-text]').textContent = s[0].toUpperCase() + s.slice(1);
    const bar = el.querySelector('[data-bar]');
    const map = { idle: 0, waiting: 33, processing: 66, success: 100, failed: 100, expired: 100 };
    bar.style.width = `${map[s] ?? 0}%`;
  };
  const setMsg = (sel, text) => { el.querySelector(sel).textContent = text; };
  const result = (html) => { el.querySelector('[data-result]').innerHTML = html; };

  // mode switch
  el.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('[data-mode]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    el.querySelector('[data-pane="magic"]').hidden = b.dataset.mode !== 'magic';
    el.querySelector('[data-pane="premium"]').hidden = b.dataset.mode !== 'premium';
  }));

  // provider status
  api('/activation/provider').then((p) => {
    el.querySelector('[data-provider]').textContent = p.configured ? 'Official activation provider configured.' : p.message;
  }).catch(() => { el.querySelector('[data-provider]').textContent = 'Official activation provider is not configured.'; });

  // Mode 1
  el.querySelector('[data-send]').addEventListener('click', async () => {
    const email = el.querySelector('[data-email]').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setMsg('[data-msg]', 'Valid email required.'); return; }
    setStatus('waiting'); setMsg('[data-msg]', '');
    try {
      const r = await api('/activation/magic-link', { method: 'POST', body: { email } });
      if (r.requestId) el.dataset.requestId = r.requestId;
      setStatus(r.status || (r.ok ? 'waiting' : 'failed'));
      setMsg('[data-msg]', r.message || (r.ok ? 'Magic link sent.' : 'Could not send.'));
      result(`<div class="notice">${esc(r.message || (r.ok ? 'Check your email for the magic link.' : 'Provider not configured.'))}</div>`);
    } catch (e) { setStatus('failed'); setMsg('[data-msg]', e.message); result(`<div class="notice">${esc(e.message)}</div>`); }
  });

  el.querySelector('[data-verify]').addEventListener('click', async () => {
    const email = el.querySelector('[data-email]').value.trim();
    const token = el.querySelector('[data-token]').value.trim();
    if (!email || !token) { setMsg('[data-msg]', 'Email and token required.'); return; }
    setStatus('processing');
    try {
      const body = { email, token }; if (el.dataset.requestId) body.requestId = el.dataset.requestId;
      const r = await api('/activation/verify', { method: 'POST', body });
      setStatus(r.status || 'failed');
      result(`<div class="notice">Status: ${esc(r.status)}${r.message ? ` — ${esc(r.message)}` : ''}</div>`);
    } catch (e) { setStatus('failed'); result(`<div class="notice">${esc(e.message)}</div>`); }
  });

  // Mode 2
  el.querySelector('[data-activate]').addEventListener('click', async () => {
    const email = el.querySelector('[data-p-email]').value.trim();
    const authorization = el.querySelector('[data-auth]').value.trim();
    if (!email || !authorization) { setMsg('[data-p-msg]', 'Email and authorization required.'); return; }
    setStatus('processing'); setMsg('[data-p-msg]', '');
    try {
      const r = await api('/activation/activate', { method: 'POST', body: { email, authorization } });
      setStatus(r.status || 'failed');
      // Success only shown if backend confirms provider confirmation
      result(`<div class="notice">Status: ${esc(r.status)}${r.message ? ` — ${esc(r.message)}` : ''}</div>`);
    } catch (e) { setStatus('failed'); result(`<div class="notice">${esc(e.message)}</div>`); }
  });

  setStatus('idle');
  return el;
}

export function openActivationWindow() {
  const win = new FloatingWindow({ title: 'Alight Motion Premium Activation', content: activationPanel(), width: 460, height: 560 });
  return win;
}

export const ACTIVATION_STATUSES = STATUSES;
