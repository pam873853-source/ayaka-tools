export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function fmtDate(d) { if (!d) return '—'; try { return new Date(d).toLocaleString(); } catch { return String(d); } }
export function fmtNum(n) { return Number(n || 0).toLocaleString(); }
export function skeletonCards(n = 4) { return `<div class="grid grid-4">${Array.from({ length: n }, () => '<div class="skeleton skeleton-card"></div>').join('')}</div>`; }
export function emptyState(msg = 'No data yet.', sub = '') { return `<div class="empty"><p>${esc(msg)}</p>${sub ? `<p class="muted">${esc(sub)}</p>` : ''}</div>`; }
export function errorState(msg = 'Something went wrong.') { return `<div class="error-state"><strong>Error</strong><p class="muted">${esc(msg)}</p></div>`; }
export function copyText(text, btn) {
  navigator.clipboard?.writeText(text).then(() => toast('Copied')).catch(() => toast('Copy failed'));
}
export function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 1800); }

// reveal on scroll, re-runs both directions, staggered
let observer = null;
export function observeReveals(root = document) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.querySelectorAll('.reveal').forEach((el) => el.classList.add('visible'));
    return;
  }
  if (!observer) {
    observer = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) e.target.classList.add('visible'); else e.target.classList.remove('visible'); });
    }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
  }
  root.querySelectorAll('.reveal:not(.observed)').forEach((el) => { el.classList.add('observed'); observer.observe(el); });
}

export function revealChildren(container, selector = '.reveal') { container.querySelectorAll(selector).forEach((el) => el.classList.add('reveal')); observeReveals(container); }
