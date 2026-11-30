import { FloatingWindow } from './FloatingWindow.js';
import { api } from '../api.js';
import { esc } from '../views/common.js';
import { icons } from '../icons.js';

let termWin = null;
let source = null;
let paused = false;
let buffer = [];

export function openTerminal() {
  if (termWin) { connect(); return termWin; }
  const body = `
    <div class="terminal-toolbar">
      <button class="btn btn-sm" data-clear>Clear</button>
      <button class="btn btn-sm" data-pause>Pause</button>
      <input data-filter placeholder="Filter..." style="border:1px solid var(--border);border-radius:8px;padding:5px 8px;background:var(--card);color:var(--fg);" />
      <span class="term-status" data-conn>connecting…</span>
    </div>
    <div class="terminal" data-term></div>`;
  termWin = new FloatingWindow({ title: `${icons.terminal} Terminal`, content: body, width: 520, height: 460 });
  // title is set as text; reset with icon
  termWin.el.querySelector('.fw-title').innerHTML = `${icons.terminal}<span style="margin-left:6px;">Terminal</span>`;

  const term = termWin.el.querySelector('[data-term]');
  const conn = termWin.el.querySelector('[data-conn]');
  let autoscroll = true;

  termWin.el.querySelector('[data-clear]').addEventListener('click', () => { term.innerHTML = ''; buffer = []; });
  termWin.el.querySelector('[data-pause]').addEventListener('click', (e) => { paused = !paused; e.target.textContent = paused ? 'Resume' : 'Pause'; if (!paused) connect(); else if (source) { source.close(); conn.textContent = 'paused'; } });
  termWin.el.querySelector('[data-filter]').addEventListener('input', (e) => render(e.target.value));

  function fmt(entry) {
    const t = new Date(entry.time).toLocaleTimeString();
    return `<span class="t-time">[${esc(t)}]</span> <span class="t-${esc(entry.level)}">${esc(entry.message)}</span>`;
  }
  function render(filter = '') {
    const f = filter.toUpperCase();
    term.innerHTML = buffer.filter((e) => !f || e.message.toUpperCase().includes(f) || e.level.includes(f)).map(fmt).join('\n');
    if (autoscroll) term.scrollTop = term.scrollHeight;
  }

  // restore safe recent logs
  api('/terminal/logs?limit=100').then((r) => { buffer = (r.items || []).slice(-200); render(); }).catch(() => {});

  function connect() {
    if (source) source.close();
    source = new EventSource('/api/v1/terminal/stream');
    source.addEventListener('open', () => { conn.textContent = 'connected'; });
    source.addEventListener('log', (ev) => { if (paused) return; let entry; try { entry = JSON.parse(ev.data); } catch { return; } buffer.push(entry); if (buffer.length > 500) buffer.shift(); render(termWin.el.querySelector('[data-filter]').value); });
    source.addEventListener('error', () => { conn.textContent = 'reconnecting…'; });
  }
  connect();

  return termWin;
}
