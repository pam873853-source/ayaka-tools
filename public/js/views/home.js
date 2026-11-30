import { api } from '../api.js';
import { icons } from '../icons.js';
import { esc, fmtNum, skeletonCards, emptyState, errorState, observeReveals } from './common.js';

const QUICK = [
  { label: 'TikTok Downloader', href: '/docs?category=tiktok', icon: icons.tiktok },
  { label: 'Instagram Downloader', href: '/docs?category=instagram', icon: icons.instagram },
  { label: 'YouTube Downloader', href: '/docs?category=youtube', icon: icons.youtube },
  { label: 'Alight Motion', href: '/alight-motion', icon: icons.alight },
  { label: 'Media Converter', href: '/docs?category=media-tools', icon: icons.converter },
  { label: 'API Documentation', href: '/docs', icon: icons.docs },
];

export async function renderHome(root) {
  root.innerHTML = `
    <section class="hero reveal">
      <h1 class="page-title">Welcome to AYAKA SYNC</h1>
      <p class="page-sub">Your all-in-one multimedia downloader and digital tools platform. Download, organize, convert and manage your media tools in one clean and simple workspace.</p>
      <p class="page-sub" style="margin:4px 0 0;font-weight:600;letter-spacing:.4px;">One Sync. All Media.</p>
      <div class="tabs" style="margin-top:12px;">
        <span class="tab active" id="srv-badge">Server: checking…</span>
        <span class="tab" id="api-badge">API: checking…</span>
        <span class="tab" id="db-badge">Database: checking…</span>
      </div>
      <div class="input-row" style="margin-top:14px;">
        <a class="btn btn-primary" href="/docs" data-link>Explore Docs</a>
        <a class="btn" href="/alight-motion" data-link>Alight Motion Premium</a>
      </div>
    </section>

    <h2 class="page-title" style="font-size:18px;margin:8px 0 12px;">Dashboard</h2>
    <div id="cards">${skeletonCards(6)}</div>

    <h2 class="page-title" style="font-size:18px;margin:24px 0 12px;">Quick access</h2>
    <div class="grid grid-3" id="quick">
      ${QUICK.map((q, i) => `<a class="quick-card reveal stagger-${(i % 4) + 1}" href="${q.href}" data-link><span class="quick-icon">${q.icon}</span><span>${esc(q.label)}</span></a>`).join('')}
    </div>

    <h2 class="page-title" style="font-size:18px;margin:24px 0 12px;">Activity</h2>
    <div id="activity"><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line"></div></div>
  `;

  // health badges
  try {
    const h = await api('/health');
    root.querySelector('#srv-badge').textContent = `Server: ${h.server}`;
    root.querySelector('#api-badge').textContent = `API: ${h.api}`;
    root.querySelector('#db-badge').textContent = `Database: ${h.database}`;
  } catch { /* keep checking text */ }

  // cards
  try {
    const s = await api('/statistics?range=all');
    const t = s.totals;
    const cards = [
      ['Total Visitors', t.total_visitors], ['Total Downloads', t.total_downloads], ['Total API Requests', t.total_api_requests],
      ['Total Services', t.total_active_services], ['Server Status', s.server_status], ['Database Status', s.database_status],
    ];
    root.querySelector('#cards').innerHTML = `<div class="grid grid-4">${cards.map((c, i) => `
      <div class="card reveal stagger-${(i % 4) + 1}"><div class="stat-label">${esc(c[0])}</div><div class="stat-value">${typeof c[1] === 'number' ? fmtNum(c[1]) : esc(c[1])}</div></div>`).join('')}</div>`;
  } catch (e) { root.querySelector('#cards').innerHTML = errorState(e.message); }

  // activity
  try {
    const a = await api('/activity?limit=8');
    const sections = [
      ['Aktivitas terbaru / Recent requests', (a.recent_requests || []).map((r) => `<li>${esc(r.method)} ${esc(r.path)} → ${r.status_code}</li>`).join('')],
      ['Download terakhir / Recent downloads', (a.recent_downloads || []).map((r) => `<li>${esc(r.platform)} · ${esc(r.media_type)} · ${esc(r.status)}</li>`).join('')],
      ['Aktivitas layanan / Service activity', (a.service_activity || []).map((r) => `<li>${esc(r.platform)} · ${esc(r.status)}</li>`).join('')],
      ['Riwayat pengguna / User activity', (a.user_activity || []).map((r) => `<li>${esc(r.username)}</li>`).join('')],
    ];
    root.querySelector('#activity').innerHTML = `<div class="grid grid-2">${sections.map(([t, items]) => `<div class="card"><h3>${esc(t)}</h3>${items ? `<ul style="margin:8px 0 0;padding-left:18px;color:var(--muted);font-size:13px;">${items}</ul>` : emptyState('No data yet.')}</div>`).join('')}</div>`;
  } catch (e) { root.querySelector('#activity').innerHTML = errorState(e.message); }

  observeReveals(root);
}
