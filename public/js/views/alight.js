import { api } from '../api.js';
import { activationPanel } from '../components/activation.js';

export async function renderAlightMotion(root) {
  root.innerHTML = `
    <h1 class="page-title">Alight Motion</h1>
    <p class="page-sub">Premium activation via official providers only. No unauthorized account changes, no token misuse, no subscription manipulation.</p>
    <div id="provider" class="notice" style="margin-bottom:14px;">Checking provider…</div>
    <div id="panel"></div>`;
  try {
    const p = await api('/activation/provider');
    root.querySelector('#provider').textContent = p.configured ? 'Official activation provider configured.' : p.message;
  } catch { root.querySelector('#provider').textContent = 'Official activation provider is not configured.'; }
  root.querySelector('#panel').appendChild(activationPanel());
}
