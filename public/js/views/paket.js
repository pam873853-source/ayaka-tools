import { api } from '../api.js';
import { iconForCategory } from '../icons.js';
import { esc, emptyState, errorState } from './common.js';

// "Paket" — service packages / download folder system.
export async function renderPaket(root) {
  root.innerHTML = `<h1 class="page-title">Paket</h1><p class="page-sub">Service packages — download folders & tool groups.</p><div id="paket">Loading…</div>`;
  try {
    const cats = (await api('/categories')).items || [];
    root.querySelector('#paket').innerHTML = `<div class="grid grid-3">${cats.map((c) => `
      <a class="card folder" href="/docs?category=${esc(c.slug)}" data-link>
        <div class="folder-head" style="padding:0;"><span class="nav-icon">${iconForCategory(c.slug)}</span><strong>${esc(c.name)}</strong></div>
        <p class="muted" style="margin:8px 0;">${esc(c.description)}</p>
        <p class="muted">${c.service_count} tools · ${c.service_count} endpoint${c.service_count === 1 ? '' : 's'}</p>
      </a>`).join('')}</div>`;
  } catch (e) { root.querySelector('#paket').innerHTML = errorState(e.message); }
}
