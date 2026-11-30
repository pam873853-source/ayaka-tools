import { api, getCurrentUser } from '../api.js';
import { esc, fmtDate, emptyState, errorState, skeletonCards } from './common.js';

let page = 1;

export async function renderHistory(root) {
  if (!getCurrentUser()) { root.innerHTML = `<h1 class="page-title">History</h1><div class="notice">Please <a href="/login" data-link>log in</a> to view your history.</div>`; return; }

  root.innerHTML = `
    <h1 class="page-title">History</h1>
    <p class="page-sub">Your download & processing history.</p>
    <div class="search-bar"><input id="h-search" type="search" placeholder="Search..." /></div>
    <div class="tabs" style="margin-top:10px;">
      <select id="h-platform"><option value="">All platforms</option></select>
      <select id="h-status"><option value="">All status</option><option>completed</option><option>failed</option><option>provider_not_configured</option><option>cancelled</option></select>
      <button class="btn btn-sm" id="h-clear">Clear history</button>
    </div>
    <div id="h-list" style="margin-top:12px;">${skeletonCards(3)}</div>
    <div class="input-row" style="justify-content:center;margin-top:12px;" id="h-pager"></div>`;

  // platform options
  try { const cats = (await api('/categories')).items; root.querySelector('#h-platform').innerHTML = '<option value="">All platforms</option>' + cats.map((c) => `<option value="${esc(c.slug)}">${esc(c.name)}</option>`).join(''); } catch { /* */ }

  async function load() {
    const list = root.querySelector('#h-list');
    list.innerHTML = skeletonCards(3);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: '15' });
      const s = root.querySelector('#h-search').value.trim(); if (s) qs.set('search', s);
      const p = root.querySelector('#h-platform').value; if (p) qs.set('platform', p);
      const st = root.querySelector('#h-status').value; if (st) qs.set('status', st);
      const r = await api(`/history?${qs.toString()}`);
      if (!r.items.length) { list.innerHTML = emptyState('No history yet.'); root.querySelector('#h-pager').innerHTML = ''; return; }
      list.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Platform</th><th>Type</th><th>Status</th><th>Source</th><th>Time</th><th></th></tr></thead><tbody>
        ${r.items.map((h) => `<tr>
          <td>${esc(h.platform)}</td><td>${esc(h.media_type)}</td><td><span class="status-pill">${esc(h.status)}</span></td>
          <td style="max-width:240px;overflow:hidden;text-overflow:ellipsis;">${esc(h.source_url || '—')}</td><td>${fmtDate(h.created_at)}</td>
          <td><button class="btn btn-sm" data-del="${esc(h.id)}">Delete</button></td></tr>`).join('')}
      </tbody></table></div>`;
      list.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => { await api(`/history/${b.dataset.del}`, { method: 'DELETE' }); load(); }));
      root.querySelector('#h-pager').innerHTML = `<button class="btn btn-sm" ${page <= 1 ? 'disabled' : ''} id="prev">Prev</button><span class="muted">${page} / ${r.pages}</span><button class="btn btn-sm" ${page >= r.pages ? 'disabled' : ''} id="next">Next</button>`;
      root.querySelector('#prev')?.addEventListener('click', () => { page = Math.max(1, page - 1); load(); });
      root.querySelector('#next')?.addEventListener('click', () => { page += 1; load(); });
    } catch (e) { list.innerHTML = errorState(e.message); }
  }

  let t; root.querySelector('#h-search').addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { page = 1; load(); }, 250); });
  root.querySelector('#h-platform').addEventListener('change', () => { page = 1; load(); });
  root.querySelector('#h-status').addEventListener('change', () => { page = 1; load(); });
  root.querySelector('#h-clear').addEventListener('click', async () => { if (confirm('Clear all history?')) { await api('/history/clear', { method: 'POST', body: {} }); page = 1; load(); } });

  load();
}
