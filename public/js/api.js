const BASE = '/api/v1';

let csrfToken = null;
let currentUser = null;

export function getCurrentUser() { return currentUser; }
export function setCurrentUser(u) { currentUser = u; window.dispatchEvent(new CustomEvent('user-change', { detail: u })); }

async function ensureCsrf() {
  if (csrfToken) return csrfToken;
  const res = await fetch(`${BASE}/auth/csrf`, { credentials: 'same-origin' });
  const data = await res.json();
  csrfToken = data.csrfToken;
  return csrfToken;
}

export async function api(path, { method = 'GET', body, form, headers = {} } = {}) {
  const opts = { method, credentials: 'same-origin', headers: { ...headers } };
  if (method !== 'GET' && method !== 'HEAD') {
    opts.headers['x-csrf-token'] = await ensureCsrf();
  }
  if (form) {
    opts.body = form; // FormData; browser sets content-type
  } else if (body !== undefined) {
    opts.headers['content-type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }

  let res = await fetch(`${BASE}${path}`, opts);
  // CSRF token refresh retry once
  if (res.status === 403) {
    const clone = await res.clone().json().catch(() => null);
    if (clone?.error?.code === 'csrf_failed') {
      csrfToken = null;
      opts.headers['x-csrf-token'] = await ensureCsrf();
      res = await fetch(`${BASE}${path}`, opts);
    }
  }

  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  if (!res.ok) {
    const err = new Error(data?.error?.message || `HTTP ${res.status}`);
    err.status = res.status; err.code = data?.error?.code; err.data = data;
    throw err;
  }
  return data;
}

export async function loadMe() {
  try { const r = await api('/auth/me'); setCurrentUser(r.user); }
  catch { setCurrentUser(null); }
  return currentUser;
}
