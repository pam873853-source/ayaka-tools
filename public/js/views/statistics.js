import { api } from '../api.js';
import { esc, fmtNum, skeletonCards, emptyState, errorState, observeReveals } from './common.js';

let range = '7d';
let timer = null;

export async function renderStatistics(root) {
  root.innerHTML = `
    <h1 class="page-title">Statistics</h1>
    <p class="page-sub">Real-time statistics from Neon PostgreSQL. <span class="muted" id="updated"></span></p>
    <div class="tabs" id="range-tabs">
      ${['today', '7d', '30d', 'all'].map((r) => `<button class="tab ${r === range ? 'active' : ''}" data-range="${r}">${r === 'today' ? 'Today' : r === '7d' ? '7 Days' : r === '30d' ? '30 Days' : 'All Time'}</button>`).join('')}
    </div>
    <div id="cards">${skeletonCards(8)}</div>
    <div class="grid grid-2" style="margin-top:16px;" id="charts"></div>
    <h2 class="page-title" style="font-size:18px;margin:24px 0 12px;">Penggunaan kategori / Category usage</h2>
    <div id="cat-usage"></div>`;

  root.querySelector('#range-tabs').querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => { range = t.dataset.range; renderStatistics(root); }));

  async function refresh() {
    try {
      const s = await api(`/statistics?range=${range}`);
      const t = s.totals;
      const cards = [
        ['Total visitors', t.total_visitors], ['Total downloads', t.total_downloads], ['Total download hari ini', t.downloads_today],
        ['Total API requests', t.total_api_requests], ['Total failed requests', t.total_failed_requests], ['Total active services', t.total_active_services],
        ['Total activation attempts', t.total_activation_attempts], ['Total activation success', t.total_activation_success], ['Total activation failed', t.total_activation_failed],
      ];
      root.querySelector('#cards').innerHTML = `<div class="grid grid-4">${cards.map((c, i) => `<div class="card reveal stagger-${(i % 4) + 1}"><div class="stat-label">${esc(c[0])}</div><div class="stat-value">${fmtNum(c[1])}</div></div>`).join('')}</div>`;

      const seriesRange = range === 'today' ? 'today' : range;
      const [dls, req, vis] = await Promise.all([
        api(`/statistics/timeseries?metric=downloads&range=${seriesRange}`),
        api(`/statistics/timeseries?metric=api_requests&range=${seriesRange}`),
        api(`/statistics/timeseries?metric=visitors&range=${seriesRange}`),
      ]);
      root.querySelector('#charts').innerHTML = `
        ${chartCard('Download harian / Daily downloads', dls.series)}
        ${chartCard('Request harian / Daily requests', req.series)}
        ${chartCard('Pengunjung harian / Daily visitors', vis.series)}
        ${chartCard('Penggunaan kategori / Category usage', null, s.category_usage)}`;

      const usage = s.category_usage || [];
      root.querySelector('#cat-usage').innerHTML = usage.length
        ? `<div class="card table-wrap"><table><thead><tr><th>Category</th><th>Count</th></tr></thead><tbody>${usage.map((u) => `<tr><td>${esc(u.category)}</td><td>${u.count}</td></tr>`).join('')}</tbody></table></div>`
        : emptyState('No category usage yet.');

      root.querySelector('#updated').textContent = `Updated ${new Date(s.generated_at).toLocaleTimeString()}`;
      observeReveals(root);
    } catch (e) {
      root.querySelector('#cards').innerHTML = errorState(e.message);
    }
  }

  await refresh();
  if (timer) clearInterval(timer);
  timer = setInterval(refresh, 15000); // polling
}

function chartCard(title, series, usage) {
  if (usage) {
    const max = Math.max(1, ...usage.map((u) => u.count));
    return `<div class="card"><h3>${esc(title)}</h3>${usage.length ? svgBars(usage.map((u) => ({ label: u.category, value: u.count })), max) : emptyState('No data.')}</div>`;
  }
  const data = (series || []).map((d) => ({ label: d.date, value: d.count }));
  const max = Math.max(1, ...data.map((d) => d.value));
  return `<div class="card"><h3>${esc(title)}</h3>${data.length ? svgBars(data, max) : emptyState('No data.')}</div>`;
}

function svgBars(data, max) {
  const w = 300; const h = 180; const bw = Math.max(2, (w / data.length) - 4);
  const bars = data.map((d, i) => {
    const bh = Math.round((d.value / max) * (h - 24));
    const x = i * (w / data.length);
    return `<rect class="chart-bar" x="${x + 2}" y="${h - 18 - bh}" width="${bw}" height="${bh}"><title>${esc(d.label)}: ${d.value}</title></rect>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${bars}<line x1="0" y1="${h - 18}" x2="${w}" y2="${h - 18}" stroke="var(--border)"/></svg>`;
}
