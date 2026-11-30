import { api, loadMe, getCurrentUser, setCurrentUser } from './api.js';
import { icons } from './icons.js';
import { applyTheme } from './views/settings.js';
import { renderHome } from './views/home.js';
import { renderDocs } from './views/docs.js';
import { renderStatistics } from './views/statistics.js';
import { renderHistory } from './views/history.js';
import { renderAlightMotion } from './views/alight.js';
import { renderSettings } from './views/settings.js';
import { renderProfile } from './views/profile.js';
import { renderLogin } from './views/login.js';
import { renderCdn } from './views/cdn.js';
import { renderPaket } from './views/paket.js';
import { openChat } from './components/chat.js';
import { openTerminal } from './components/terminal.js';
import { openActivationWindow } from './components/activation.js';
import { observeReveals } from './views/common.js';

const SIDEBAR = [
  { key: 'home', label: 'Home', href: '/', icon: icons.home },
  { key: 'docs', label: 'Docs', href: '/docs', icon: icons.docs },
  { key: 'statistics', label: 'Statistics', href: '/statistics', icon: icons.statistics },
  { key: 'history', label: 'History', href: '/history', icon: icons.history },
  { key: 'alight-motion', label: 'Alight Motion', href: '/alight-motion', icon: icons.alight },
  { key: 'settings', label: 'Settings', href: '/settings', icon: icons.settings },
  { key: 'profile', label: 'Profile', href: '/profile', icon: icons.profile },
];

const BOTTOM = [
  { key: 'home', label: 'Beranda', href: '/', icon: icons.home },
  { key: 'docs', label: 'Docs', href: '/docs', icon: icons.docs },
  { key: 'cdn', label: 'CDN', href: '/cdn', icon: icons.cdn },
  { key: 'paket', label: 'Paket', href: '/paket', icon: icons.paket },
  { key: 'profile', label: 'Profile', href: '/profile', icon: icons.profile },
];

const ROUTES = [
  { path: '/', key: 'home', render: renderHome },
  { path: '/docs', key: 'docs', render: renderDocs },
  { path: '/statistics', key: 'statistics', render: renderStatistics },
  { path: '/history', key: 'history', render: renderHistory },
  { path: '/alight-motion', key: 'alight-motion', render: renderAlightMotion },
  { path: '/settings', key: 'settings', render: renderSettings },
  { path: '/profile', key: 'profile', render: renderProfile },
  { path: '/login', key: 'profile', render: renderLogin },
  { path: '/cdn', key: 'cdn', render: renderCdn },
  { path: '/paket', key: 'paket', render: renderPaket },
];

let badgeCounts = {};

function buildSidebar() {
  const nav = document.getElementById('sidebar-nav');
  nav.innerHTML = SIDEBAR.map((it) => `
    <a class="nav-item" href="${it.href}" data-link data-key="${it.key}" aria-label="${it.label}">
      <span class="nav-icon">${it.icon}</span><span class="nav-label">${it.label}</span>
      ${it.key === 'docs' ? `<span class="nav-badge" data-badge>${badgeCounts.services ?? ''}</span>` : ''}
      <span class="tooltip">${it.label}</span></a>`).join('');
  // Alight Motion quick action appended
  nav.insertAdjacentHTML('beforeend', `<button class="nav-item" id="nav-activation" data-key="alight-motion-action"><span class="nav-icon">${icons.sparkles}</span><span class="nav-label">Activation</span><span class="tooltip">Alight Motion Activation</span></button>`);
  document.getElementById('nav-activation').addEventListener('click', () => openActivationWindow());
}

function buildBottomNav() {
  document.getElementById('bottom-nav').innerHTML = BOTTOM.map((it) => `
    <a class="bn-item" href="${it.href}" data-link data-key="${it.key}"><span class="nav-icon">${it.icon}</span><span>${it.label}</span></a>`).join('');
}

function setActive(key) {
  document.querySelectorAll('[data-key]').forEach((el) => el.classList.toggle('active', el.dataset.key === key || (el.dataset.key === key + '-action')));
}

async function navigate(path, query = '', push = true) {
  const main = document.getElementById('main');
  const route = ROUTES.find((r) => r.path === path) || ROUTES[0];
  setActive(route.key);
  main.innerHTML = '<div class="skeleton skeleton-card"></div><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line"></div>';
  try { await route.render(main, query); } catch (e) { main.innerHTML = `<div class="error-state"><strong>Error</strong><p class="muted">${e.message}</p></div>`; }
  observeReveals(main);
  window.scrollTo({ top: 0 });
  document.title = route.path === '/' ? 'AYAKA SYNC — One Sync. All Media.' : `${route.key} · AYAKA SYNC`;
  if (push) history.pushState(null, '', path + (query ? `?${query}` : ''));
  closeDrawer();
}

function currentRoute() {
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const query = location.search.replace(/^\?/, '');
  return { path, query };
}

// intercept links
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-link]');
  if (!a) return;
  const url = new URL(a.href, location.origin);
  if (url.origin !== location.origin) return;
  e.preventDefault();
  navigate(url.pathname, url.search.replace(/^\?/, ''));
});
window.addEventListener('popstate', () => { const { path, query } = currentRoute(); navigate(path, query, false); });

// header behaviors
const header = document.getElementById('app-header');
window.addEventListener('scroll', () => header.classList.toggle('scrolled', window.scrollY > 8));

const sidebar = document.getElementById('sidebar');
document.getElementById('menu-toggle').addEventListener('click', () => sidebar.classList.toggle('open'));
function closeDrawer() { sidebar.classList.remove('open'); }
document.getElementById('sidebar-collapse').addEventListener('click', () => {
  sidebar.classList.toggle('collapsed');
  localStorage.setItem('ayaka-sidebar', sidebar.classList.contains('collapsed') ? 'collapsed' : 'expanded');
});
// clicking outside drawer on mobile closes
document.getElementById('main').addEventListener('click', () => { if (window.innerWidth <= 860) closeDrawer(); });

document.getElementById('theme-toggle').addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  localStorage.setItem('ayaka-theme', cur); applyTheme(cur);
});
document.getElementById('chat-toggle').addEventListener('click', () => openChat());
document.getElementById('terminal-fab').addEventListener('click', () => openTerminal());

// profile/login indicator
function updateProfile() {
  const u = getCurrentUser();
  document.getElementById('profile-initial').textContent = u ? u.username[0].toUpperCase() : '?';
  document.getElementById('profile-link').setAttribute('title', u ? u.username : 'Login');
  document.getElementById('profile-link').setAttribute('href', u ? '/profile' : '/login');
}
window.addEventListener('user-change', updateProfile);

// server badge poll
async function pollServer() {
  try { const h = await api('/health'); const b = document.getElementById('server-badge'); b.classList.toggle('ok', h.database_ok); b.classList.toggle('err', !h.database_ok); b.querySelector('.label').textContent = h.database_ok ? `${h.server} · db ok` : `${h.server} · db ${h.database}`; }
  catch { const b = document.getElementById('server-badge'); b.classList.add('err'); b.querySelector('.label').textContent = 'offline'; }
}

// init
async function init() {
  applyTheme(localStorage.getItem('ayaka-theme') || 'system');
  if (localStorage.getItem('ayaka-sidebar') === 'collapsed') sidebar.classList.add('collapsed');
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if ((localStorage.getItem('ayaka-theme') || 'system') === 'system') applyTheme('system'); });

  buildSidebar(); buildBottomNav(); updateProfile();
  await loadMe(); updateProfile();

  // badge: total services
  try { const s = await api('/statistics?range=all'); badgeCounts.services = s.totals.total_active_services; const b = document.querySelector('[data-badge]'); if (b) b.textContent = badgeCounts.services; } catch { /* */ }

  pollServer(); setInterval(pollServer, 15000);
  const { path, query } = currentRoute();
  await navigate(path, query, false);
}

init();
