import { api } from '../api.js';
import { icons, iconForCategory } from '../icons.js';
import { esc, skeletonCards, emptyState, errorState, observeReveals, copyText } from '../views/common.js';
import { downloaderPanel } from '../components/downloader.js';
import { openApiTest } from '../components/apiTest.js';

const TAB_LABELS = {
  all: 'All', tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', facebook: 'Facebook',
  twitter: 'Twitter / X', pinterest: 'Pinterest', spotify: 'Spotify', 'alight-motion': 'Alight Motion',
  anime: 'Anime & Donghua', 'media-tools': 'Media Tools', other: 'Other',
};

// platforms that get a live downloader panel
const DOWNLOADER_PLATFORMS = new Set(['tiktok', 'instagram', 'youtube', 'facebook', 'twitter', 'pinterest', 'spotify', 'anime']);

export async function renderDocs(root, query = '') {
  const params = new URLSearchParams(query);
  let activeCategory = params.get('category') || 'all';

  root.innerHTML = `
    <h1 class="page-title">API Documentation</h1>
    <p class="page-sub">Download folders, service registry, and API endpoints. Counts are computed from the live database registry.</p>
    <div class="search-bar reveal">
      ${icons.search}
      <input id="doc-search" type="search" placeholder="Search endpoint, service, name, description, category..." aria-label="Search endpoint" />
    </div>
    <div class="tabs" id="tabs"></div>
    <div id="docs-list">${skeletonCards(3)}</div>`;

  let categories = [];
  try { categories = (await api('/categories')).items || []; } catch { /* */ }

  const tabsEl = root.querySelector('#tabs');
  function renderTabs() {
    const all = `<button class="tab ${activeCategory === 'all' ? 'active' : ''}" data-cat="all">All</button>`;
    tabsEl.innerHTML = all + categories.map((c) => `
      <button class="tab ${activeCategory === c.slug ? 'active' : ''}" data-cat="${esc(c.slug)}">
        ${esc(TAB_LABELS[c.slug] || c.name)}<span class="count">${c.service_count}</span>
      </button>`).join('');
    tabsEl.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => {
      activeCategory = t.dataset.cat; renderTabs(); load();
      history.replaceState(null, '', `/docs${activeCategory !== 'all' ? `?category=${activeCategory}` : ''}`);
    }));
  }

  const listEl = root.querySelector('#docs-list');
  async function load() {
    const search = root.querySelector('#doc-search').value.trim();
    listEl.innerHTML = skeletonCards(3);
    try {
      const qs = new URLSearchParams();
      if (activeCategory !== 'all') qs.set('category', activeCategory);
      if (search) qs.set('search', search);
      qs.set('limit', '200');
      const { items } = await api(`/services?${qs.toString()}`);
      renderList(items, categories);
    } catch (e) { listEl.innerHTML = errorState(e.message); }
  }

  let searchTimer;
  root.querySelector('#doc-search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(load, 250); });

  function renderList(items, cats) {
    if (!items.length) { listEl.innerHTML = emptyState('No services match.', 'Try a different search or category.'); return; }
    // group by category for folder/accordion view
    const groups = {};
    for (const s of items) { (groups[s.category_slug] ||= []).push(s); }
    const catMap = Object.fromEntries(cats.map((c) => [c.slug, c]));

    listEl.innerHTML = Object.entries(groups).map(([slug, services]) => {
      const cat = catMap[slug] || { name: slug, service_count: services.length };
      return `
      <section class="accordion reveal" data-acc data-slug="${esc(slug)}">
        <button class="accordion-head" aria-expanded="false" data-cat="${esc(slug)}">
          <span class="nav-icon">${iconForCategory(slug)}</span>
          <span class="acc-name">${esc(cat.name)}</span>
          <span class="acc-count">${services.length} endpoint${services.length === 1 ? '' : 's'}</span>
          <span class="chev">${icons.chevron}</span>
        </button>
        <div class="accordion-body" data-body>
          ${DOWNLOADER_PLATFORMS.has(slug) ? '<div class="service-item" data-dl></div>' : ''}
          ${services.map((s) => serviceHtml(s)).join('')}
        </div>
      </section>`;
    }).join('');

    // wire accordions
    listEl.querySelectorAll('[data-acc]').forEach((acc) => {
      acc.querySelector('.accordion-head').addEventListener('click', () => {
        acc.classList.toggle('open');
        acc.querySelector('.accordion-head').setAttribute('aria-expanded', acc.classList.contains('open') ? 'true' : 'false');
      });
      // open first
      acc.classList.add('open'); acc.querySelector('.accordion-head').setAttribute('aria-expanded', 'true');
    });

    // inject downloader panels per slug
    listEl.querySelectorAll('[data-acc][data-slug]').forEach((acc) => {
      const slug = acc.dataset.slug;
      const dl = acc.querySelector('[data-dl]');
      if (dl && DOWNLOADER_PLATFORMS.has(slug)) dl.appendChild(downloaderPanel(slug));
    });

    // copy + test buttons
    listEl.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => copyText(b.dataset.copy)));
    listEl.querySelectorAll('[data-test]').forEach((b) => b.addEventListener('click', () => {
      const s = items.find((x) => x.slug === b.dataset.test); openApiTest(s);
    }));

    observeReveals(listEl);
  }

  renderTabs(); load(); observeReveals(root);
}

function serviceHtml(s) {
  const params = Array.isArray(s.parameters) ? s.parameters : [];
  return `
  <div class="service-item">
    <div class="service-head">
      <span class="method ${esc(s.method)}">${esc(s.method)}</span>
      <strong>${esc(s.name)}</strong>
      <code class="endpoint">${esc(s.endpoint)}</code>
      ${s.requires_auth ? '<span class="status-pill">auth</span>' : ''}
    </div>
    <p class="muted" style="margin:6px 0;">${esc(s.description)}</p>
    ${params.length ? `<details><summary class="muted" style="cursor:pointer;font-size:13px;">Parameters</summary>
      <table><thead><tr><th>Name</th><th>In</th><th>Type</th><th>Required</th><th>Description</th></tr></thead>
      <tbody>${params.map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(p.in)}</td><td>${esc(p.type)}</td><td>${p.required ? 'yes' : 'no'}</td><td>${esc(p.description || '')}</td></tr>`).join('')}</tbody></table></details>` : ''}
    <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
      <div class="code-block" style="flex:1;min-width:200px;"><pre class="code">${esc(JSON.stringify(s.request_example ?? {}, null, 2))}</pre>
        <button class="btn btn-sm copy-btn" data-copy="${esc(JSON.stringify(s.request_example ?? {}))}">${icons.copy}</button></div>
      <div class="code-block" style="flex:1;min-width:200px;"><pre class="code">${esc(JSON.stringify(s.response_example ?? {}, null, 2))}</pre></div>
    </div>
    <p class="muted" style="font-size:12px;margin-top:6px;">Error: <code>${esc(JSON.stringify(s.error_response ?? {}))}</code></p>
    <div style="margin-top:8px;display:flex;gap:6px;">
      <button class="btn btn-sm" data-copy="${esc(s.endpoint)}">Copy endpoint</button>
      <button class="btn btn-sm" data-test="${esc(s.slug)}">API test panel</button>
    </div>
  </div>`;
}
