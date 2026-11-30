import { api } from '../api.js';
import { esc, fmtDate, emptyState, errorState } from './common.js';

export async function renderCdn(root) {
  root.innerHTML = `<h1 class="page-title">CDN</h1><p class="page-sub">Media artifacts & storage. Large media is never stored in the database.</p><div id="cdn">Loading…</div>`;
  try {
    const c = await api('/cdn');
    root.querySelector('#cdn').innerHTML = `
      <div class="grid grid-2">
        <div class="card"><h3>Storage</h3>
          <p><strong>Backend:</strong> ${esc(c.storage)}</p>
          <p><strong>CDN base URL:</strong> ${esc(c.cdn_base_url || '—')}</p>
          <p><strong>Object storage configured:</strong> ${c.object_storage_configured ? 'yes' : 'no'}</p>
          <p><strong>Expiry (ms):</strong> ${c.expiry_ms}</p>
          <p class="muted">${esc(c.note)}</p></div>
        <div class="card"><h3>Conversions</h3><p class="stat-value">${c.conversion_count ?? 0}</p><p class="muted">total recorded conversions</p></div>
      </div>
      <h2 class="page-title" style="font-size:18px;margin:20px 0 12px;">Recent artifacts</h2>
      ${c.recent_artifacts?.length ? `<div class="table-wrap"><table><thead><tr><th>Platform</th><th>Type</th><th>Status</th><th>Time</th></tr></thead><tbody>${c.recent_artifacts.map((a) => `<tr><td>${esc(a.platform)}</td><td>${esc(a.media_type)}</td><td>${esc(a.status)}</td><td>${fmtDate(a.created_at)}</td></tr>`).join('')}</tbody></table></div>` : emptyState('No artifacts yet.')}`;
  } catch (e) { root.querySelector('#cdn').innerHTML = errorState(e.message); }
}
