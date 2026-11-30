import { api } from '../api.js';
import { esc, fmtNum, emptyState, errorState } from './common.js';

export async function renderSettings(root) {
  root.innerHTML = `
    <h1 class="page-title">Settings</h1>
    <p class="page-sub">Appearance, layout, and system information.</p>
    <div class="grid grid-2">
      <div class="card">
        <h3>Appearance</h3>
        <div class="field"><label>Theme</label><select id="set-theme"><option value="light">Light</option><option value="dark">Dark</option><option value="system">System</option></select></div>
        <div class="field"><label><input type="checkbox" id="set-collapsed" /> Collapsed sidebar</label></div>
        <h3>Server</h3>
        <p class="muted" id="sys-info">Loading…</p>
      </div>
      <div class="card">
        <h3>System settings</h3>
        <div id="sys-settings"></div>
      </div>
    </div>`;

  // restore local prefs
  const theme = localStorage.getItem('ayaka-theme') || 'system';
  root.querySelector('#set-theme').value = theme;
  root.querySelector('#set-collapsed').checked = localStorage.getItem('ayaka-sidebar') === 'collapsed';
  root.querySelector('#set-theme').addEventListener('change', (e) => { localStorage.setItem('ayaka-theme', e.target.value); applyTheme(e.target.value); });
  root.querySelector('#set-collapsed').addEventListener('change', (e) => { localStorage.setItem('ayaka-sidebar', e.target.checked ? 'collapsed' : 'expanded'); document.getElementById('sidebar').classList.toggle('collapsed', e.target.checked); });

  try {
    const s = await api('/settings');
    root.querySelector('#sys-info').innerHTML = `Node ${esc(s.runtime?.node)} · uptime ${fmtNum(s.runtime?.uptime_seconds)}s · ${esc(s.app?.name)}`;
    const entries = Object.entries(s.settings || {});
    root.querySelector('#sys-settings').innerHTML = entries.length ? entries.map(([k, v]) => `<p><strong>${esc(k)}:</strong> ${esc(JSON.stringify(v))}</p>`).join('') : emptyState('No settings.');
  } catch (e) { root.querySelector('#sys-settings').innerHTML = errorState(e.message); }
}

export function applyTheme(theme) {
  let t = theme;
  if (theme === 'system') t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
}
