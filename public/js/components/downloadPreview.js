import { FloatingWindow } from './FloatingWindow.js';
import { esc } from '../views/common.js';

let previewWin = null;

export function openDownloadPreview(result) {
  const d = result?.data || result?.metadata || result?.result || {};
  const meta = d.metadata || d;
  const thumb = meta.thumbnail || d.thumbnail || meta.cover || '';
  const title = meta.title || meta.name || d.title || 'Download preview';
  const status = result?.status || (result?.ok === false ? 'failed' : 'completed');
  const notConfigured = result?.status === 'provider_not_configured' || result?.error?.code === 'provider_not_configured';

  const html = `
    <div class="act-status"><span class="dot"></span> ${esc(status)}</div>
    ${notConfigured ? '<div class="notice" style="margin-top:8px;">Downloader provider is not configured.</div>' : ''}
    ${thumb ? `<img class="preview-media" style="margin-top:8px;" src="${esc(thumb)}" alt="" referrerpolicy="no-referrer" loading="lazy" />` : ''}
    <h3 style="margin:8px 0 4px;">${esc(title)}</h3>
    <p class="muted">${esc(meta.author || meta.artist || d.author || '')}</p>`;

  if (previewWin) previewWin.setContent(html); else previewWin = new FloatingWindow({ title: 'Download preview', content: html, width: 360, height: 420 });
}
