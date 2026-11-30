import { api, getCurrentUser } from '../api.js';
import { esc, fmtDate, emptyState, errorState } from './common.js';

export async function renderProfile(root) {
  const user = getCurrentUser();
  if (!user) { root.innerHTML = `<h1 class="page-title">Profile</h1><div class="notice">Please <a href="/login" data-link>log in</a>.</div>`; return; }

  root.innerHTML = `<h1 class="page-title">Profile</h1><div id="p"></div>`;
  try {
    const p = await api('/auth/profile');
    const u = p.user;
    root.querySelector('#p').innerHTML = `
      <div class="grid grid-2">
        <div class="card">
          <h3>Account</h3>
          <p><strong>Username:</strong> ${esc(u.username)}</p>
          <p><strong>Email:</strong> ${esc(u.email)}</p>
          <p><strong>Account status:</strong> <span class="status-pill">${esc(p.account_status)}</span></p>
          <p><strong>Email verified:</strong> ${u.email_verified ? 'yes' : 'no'}</p>
          <p><strong>Role:</strong> ${esc(u.role)}</p>
          <p><strong>Joined date:</strong> ${fmtDate(p.joined_at)}</p>
        </div>
        <div class="card">
          <h3>User activity</h3>
          <p><strong>Total downloads:</strong> ${p.user_activity?.total_downloads ?? 0}</p>
          <h3 style="margin-top:12px;">Edit profile</h3>
          <div class="field"><label>Username</label><input id="e-user" value="${esc(u.username)}" /></div>
          <div class="field"><label>Email</label><input id="e-email" value="${esc(u.email)}" /></div>
          <button class="btn btn-sm" id="e-save">Save</button>
          <h3 style="margin-top:16px;">Change password</h3>
          <div class="field"><label>Current password</label><input id="cp-cur" type="password" /></div>
          <div class="field"><label>New password</label><input id="cp-new" type="password" /></div>
          <button class="btn btn-sm" id="cp-save">Change password</button>
          <p class="muted" id="p-msg"></p>
        </div>
      </div>
      <h2 class="page-title" style="font-size:18px;margin:20px 0 12px;">Download history</h2>
      <div id="p-hist"></div>
      <h2 class="page-title" style="font-size:18px;margin:20px 0 12px;">Session management</h2>
      <div id="p-sess"></div>
      <button class="btn btn-sm" id="logout-all">Logout all sessions</button>
      <button class="btn btn-sm" id="logout">Logout</button>`;

    // history
    root.querySelector('#p-hist').innerHTML = p.download_history?.length
      ? `<div class="table-wrap"><table><tbody>${p.download_history.map((h) => `<tr><td>${esc(h.platform)}</td><td>${esc(h.media_type)}</td><td>${esc(h.status)}</td><td>${fmtDate(h.created_at)}</td></tr>`).join('')}</tbody></table></div>`
      : emptyState('No downloads yet.');

    // sessions
    try {
      const s = await api('/auth/sessions');
      root.querySelector('#p-sess').innerHTML = `<table><tbody>${s.sessions.map((x) => `<tr><td>${x.current ? 'current' : 'session'}</td><td>${fmtDate(x.expire)}</td><td>${x.current ? '' : `<button class="btn btn-sm" data-revoke="${esc(x.sid)}">Revoke</button>`}</td></tr>`).join('')}</tbody></table>`;
      root.querySelectorAll('[data-revoke]').forEach((b) => b.addEventListener('click', async () => { await api(`/auth/sessions/${b.dataset.revoke}`, { method: 'DELETE' }); renderProfile(root); }));
    } catch { /* */ }

    const msg = root.querySelector('#p-msg');
    root.querySelector('#e-save').addEventListener('click', async () => {
      try { await api('/auth/profile', { method: 'PATCH', body: { username: root.querySelector('#e-user').value, email: root.querySelector('#e-email').value } }); msg.textContent = 'Saved.'; }
      catch (e) { msg.textContent = e.message; }
    });
    root.querySelector('#cp-save').addEventListener('click', async () => {
      try { await api('/auth/change-password', { method: 'POST', body: { currentPassword: root.querySelector('#cp-cur').value, newPassword: root.querySelector('#cp-new').value } }); msg.textContent = 'Password changed.'; }
      catch (e) { msg.textContent = e.message; }
    });
    root.querySelector('#logout-all').addEventListener('click', async () => { await api('/auth/logout-all', { method: 'POST', body: {} }); location.href = '/login'; });
    root.querySelector('#logout').addEventListener('click', async () => { await api('/auth/logout', { method: 'POST', body: {} }); location.href = '/'; });
  } catch (e) { root.querySelector('#p').innerHTML = errorState(e.message); }
}
