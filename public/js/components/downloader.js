import { api } from '../api.js';
import { esc } from '../views/common.js';
import { openDownloadPreview } from './downloadPreview.js';

// Per-platform downloader panel. Real backend; provider honest.
export function downloaderPanel(platform) {
  const wrap = document.createElement('div');
  wrap.className = 'downloader';
  wrap.innerHTML = `
    <div class="field">
      <label>Source URL</label>
      <div class="input-row">
        <input type="url" data-url placeholder="https://..." />
        <select data-type>
          <option value="video">Video</option>
          <option value="audio">Audio / MP3</option>
          <option value="image">Image</option>
          <option value="slideshow">Slideshow</option>
          <option value="metadata">Metadata</option>
        </select>
      </div>
    </div>
    <div class="input-row">
      <button class="btn btn-primary btn-sm" data-fetch>Fetch</button>
      <button class="btn btn-sm" data-download>Download</button>
      <button class="btn btn-sm" data-copy disabled>Copy URL</button>
      <span class="muted" data-msg></span>
    </div>
    <div data-preview style="margin-top:12px;"></div>`;

  const urlInput = wrap.querySelector('[data-url]');
  const typeSel = wrap.querySelector('[data-type]');
  const msg = wrap.querySelector('[data-msg]');
  const preview = wrap.querySelector('[data-preview]');
  const copyBtn = wrap.querySelector('[data-copy]');
  let lastUrl = '';

  async function run(kind) {
    const url = urlInput.value.trim();
    msg.textContent = '';
    if (!url) { msg.textContent = 'Enter a URL.'; return; }
    msg.innerHTML = '<span class="spinner"></span>';
    try {
      const result = kind === 'fetch'
        ? await api('/fetch', { method: 'POST', body: { url, platform } })
        : await api('/download', { method: 'POST', body: { url, platform, type: typeSel.value, service: platform } });
      renderResult(result, preview);
      lastUrl = extractUrl(result);
      copyBtn.disabled = !lastUrl;
      msg.textContent = result.status === 'provider_not_configured' ? 'Provider not configured.' : (result.ok === false ? (result.message || 'No result.') : 'Done.');
      openDownloadPreview(result); // floating download preview window
    } catch (e) { msg.textContent = e.message; preview.innerHTML = `<div class="notice">${esc(e.message)}</div>`; }
  }

  wrap.querySelector('[data-fetch]').addEventListener('click', () => run('fetch'));
  wrap.querySelector('[data-download]').addEventListener('click', () => run('download'));
  copyBtn.addEventListener('click', () => { if (lastUrl) { navigator.clipboard?.writeText(lastUrl); msg.textContent = 'Copied.'; } });

  return wrap;
}

function extractUrl(result) {
  const d = result.data || result.metadata || result.result || {};
  return d.download_url || d.url || (Array.isArray(d.media) && d.media[0]?.url) || result.url || '';
}

function renderResult(result, preview) {
  if (!preview) return;
  if (result.status === 'provider_not_configured' || result.error?.code === 'provider_not_configured' || result.ok === false) {
    preview.innerHTML = `<div class="notice">${esc(result.message || result.error?.message || 'No media returned. Downloader provider may not be configured.')}</div>`;
    return;
  }
  const d = result.data || result.metadata || result.result || {};
  const meta = d.metadata || d;
  const thumb = meta.thumbnail || d.thumbnail || meta.cover || '';
  const title = meta.title || meta.name || d.title || '';
  const author = meta.author || meta.artist || meta.username || d.author || '';
  const mediaUrl = extractUrl(result);
  preview.innerHTML = `
    <div class="card">
      ${thumb ? `<img class="preview-media" src="${esc(thumb)}" alt="" referrerpolicy="no-referrer" loading="lazy" />` : ''}
      ${title ? `<h3 style="margin:8px 0 2px;">${esc(title)}</h3>` : ''}
      ${author ? `<p class="muted">${esc(author)}</p>` : ''}
      ${Array.isArray(d.qualities) && d.qualities.length ? `<p class="muted">Qualities: ${esc(d.qualities.join(', '))}</p>` : ''}
      ${mediaUrl ? `<p class="muted" style="word-break:break-all;">${esc(mediaUrl)}</p>` : '<p class="muted">No direct media URL returned.</p>'}
    </div>`;
}
