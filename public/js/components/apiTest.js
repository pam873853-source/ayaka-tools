import { api } from '../api.js';
import { FloatingWindow } from './FloatingWindow.js';
import { esc } from '../views/common.js';

// Floating API test panel.
export function openApiTest(service) {
  const method = service?.method || 'GET';
  const endpoint = service?.endpoint || '/api/v1/health';
  const example = service?.request_example && typeof service.request_example === 'object' ? JSON.stringify(service.request_example, null, 2) : '{}';

  const body = `
    <div class="field"><label>Method</label><select data-m>${['GET','POST','PUT','PATCH','DELETE'].map((m) => `<option ${m === method ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
    <div class="field"><label>Endpoint</label><input data-ep value="${esc(endpoint)}" /></div>
    <div class="field"><label>Body (JSON)</label><textarea data-body rows="5">${esc(method === 'GET' ? '' : example)}</textarea></div>
    <button class="btn btn-primary btn-sm" data-send>Send</button>
    <pre class="code" data-result style="margin-top:10px;">// response</pre>`;

  const win = new FloatingWindow({ title: 'API test panel', content: body, width: 420, height: 480 });

  win.el.querySelector('[data-send]').addEventListener('click', async () => {
    const m = win.el.querySelector('[data-m]').value;
    let ep = win.el.querySelector('[data-ep]').value.trim();
    const out = win.el.querySelector('[data-result]');
    out.textContent = 'sending…';
    try {
      let parsed; const raw = win.el.querySelector('[data-body]').value.trim();
      if (raw) { try { parsed = JSON.parse(raw); } catch { parsed = undefined; } }
      // map /api/v1 prefix; strip it for our api() helper
      const path = ep.startsWith('/api/v1') ? ep.slice('/api/v1'.length) : ep;
      const opts = { method: m };
      if (m !== 'GET' && m !== 'DELETE' && parsed !== undefined) opts.body = parsed;
      const res = await api(path || '/', opts);
      out.textContent = JSON.stringify(res, null, 2);
    } catch (e) {
      out.textContent = JSON.stringify({ error: { code: e.code, message: e.message }, status: e.status }, null, 2);
    }
  });
  return win;
}
