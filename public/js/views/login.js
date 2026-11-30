import { api, setCurrentUser } from '../api.js';

export async function renderLogin(root, query = '') {
  const register = new URLSearchParams(query).get('mode') === 'register';
  root.innerHTML = `
    <div style="max-width:420px;margin:8vh auto;">
      <h1 class="page-title">${register ? 'Create account' : 'Log in'}</h1>
      <p class="page-sub">AYAKA SYNC</p>
      <div class="card">
        ${register ? `<div class="field"><label>Username</label><input id="username" autocomplete="username" /></div>` : ''}
        <div class="field"><label>${register ? 'Email' : 'Email or username'}</label><input id="identifier" autocomplete="username" /></div>
        <div class="field"><label>Password</label><input id="password" type="password" autocomplete="${register ? 'new-password' : 'current-password'}" /></div>
        <button class="btn btn-primary" id="submit">${register ? 'Register' : 'Log in'}</button>
        <p class="muted" id="msg"></p>
        <p class="muted" style="margin-top:10px;">
          ${register ? `Have an account? <a href="/login" data-link>Log in</a>` : `No account? <a href="/login?mode=register" data-link>Register</a>`}
        </p>
        <p class="muted"><a href="#" id="forgot">Forgot password?</a></p>
      </div>
    </div>`;

  const msg = root.querySelector('#msg');
  root.querySelector('#submit').addEventListener('click', async () => {
    msg.textContent = '';
    try {
      if (register) {
        await api('/auth/register', { method: 'POST', body: { username: root.querySelector('#username').value, email: root.querySelector('#identifier').value, password: root.querySelector('#password').value } });
      } else {
        await api('/auth/login', { method: 'POST', body: { identifier: root.querySelector('#identifier').value, password: root.querySelector('#password').value } });
      }
      const me = await api('/auth/me'); setCurrentUser(me.user);
      location.href = '/';
    } catch (e) { msg.textContent = e.message; }
  });

  root.querySelector('#forgot').addEventListener('click', async (e) => {
    e.preventDefault();
    const email = root.querySelector('#identifier').value.trim();
    if (!email) { msg.textContent = 'Enter your email first.'; return; }
    try { await api('/auth/forgot-password', { method: 'POST', body: { email } }); msg.textContent = 'If configured, a reset link was sent.'; }
    catch (e2) { msg.textContent = e2.message; }
  });
}
