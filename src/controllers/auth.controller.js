'use strict';

const { z } = require('zod');
const { query } = require('../config/database');
const { hashPassword, verifyPassword, randomToken } = require('../utils/password');
const { safeUser, hashToken } = require('../utils/security');
const { AppError } = require('../utils/AppError');
const { emailConfigured, sendVerificationEmail, sendPasswordReset, buildUrl } = require('../services/email.service');
const { getCsrfToken } = require('../middleware/csrf.middleware');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const registerSchema = z.object({
  username: z.string().trim().min(3).max(32).regex(/^[a-zA-Z0-9_.-]+$/, 'Username may contain letters, numbers, _, ., -'),
  email: z.string().trim().toLowerCase().regex(EMAIL_RE, 'Invalid email').max(254),
  password: z.string().min(8).max(200).regex(/[a-zA-Z]/, 'Password must include a letter').regex(/[0-9]/, 'Password must include a number'),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1).max(254), // email or username
  password: z.string().min(1).max(200),
});

function parse(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) throw AppError.badRequest('Validation failed.', 'validation', r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  return r.data;
}

function regenerateSession(req) {
  return new Promise((resolve, reject) => req.session.regenerate((err) => (err ? reject(err) : resolve())));
}

async function register(req, res) {
  const { username, email, password } = parse(registerSchema, req.body);

  const exists = await query(`SELECT 1 FROM users WHERE lower(username)=lower($1) OR lower(email)=lower($2)`, [username, email]);
  if (exists.rowCount > 0) throw AppError.badRequest('Username or email already in use.', 'conflict');

  const password_hash = await hashPassword(password);
  const wantsVerify = emailConfigured();
  const verifyToken = wantsVerify ? randomToken(32) : null;

  const r = await query(
    `INSERT INTO users (username, email, password_hash, account_status, email_verified, email_verification_token_hash, email_verification_expires)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [username, email, password_hash, wantsVerify ? 'pending_verification' : 'active', !wantsVerify,
      verifyToken ? hashToken(verifyToken) : null, verifyToken ? new Date(Date.now() + 24 * 3600 * 1000) : null],
  );
  const user = r.rows[0];

  if (wantsVerify && verifyToken) {
    await sendVerificationEmail(email, buildUrl('/verify-email', verifyToken)).catch(() => {});
  }

  const prevCsrf = req.session.csrfToken;
  await regenerateSession(req);
  req.session.userId = user.id;
  req.session.csrfToken = prevCsrf || randomToken(24);

  res.status(201).json({ user: safeUser(user), emailVerificationSent: wantsVerify, csrfToken: req.session.csrfToken });
}

async function login(req, res) {
  const { identifier, password } = parse(loginSchema, req.body);
  const r = await query(`SELECT * FROM users WHERE lower(email)=lower($1) OR lower(username)=lower($1)`, [identifier]);
  const user = r.rows[0];

  // constant-time-ish: always run verifyPassword
  const ok = user ? await verifyPassword(password, user.password_hash) : await verifyPassword(password, 'scrypt$16384$8$1$00$00');
  if (!user || !ok) throw AppError.unauthorized('Invalid credentials.', 'invalid_credentials');
  if (user.account_status === 'disabled' || user.account_status === 'deleted') throw AppError.forbidden('Account is disabled.', 'account_disabled');
  // If email verification is required & configured, block login until verified.
  if (emailConfigured() && !user.email_verified && user.account_status === 'pending_verification') {
    throw AppError.forbidden('Email not verified.', 'email_not_verified');
  }

  await query(`UPDATE users SET last_login_at=NOW(), account_status=CASE WHEN account_status='pending_verification' THEN 'active' ELSE account_status END WHERE id=$1`, [user.id]);

  const prevCsrf = req.session.csrfToken;
  await regenerateSession(req);
  req.session.userId = user.id;
  req.session.csrfToken = prevCsrf || randomToken(24);

  res.json({ user: safeUser({ ...user, account_status: 'active' }), csrfToken: req.session.csrfToken });
}

async function logout(req, res) {
  await new Promise((resolve) => req.session.destroy(() => resolve()));
  res.clearCookie('ayaka.sid');
  res.json({ ok: true });
}

async function me(req, res) { res.json({ user: safeUser(req.user) }); }

async function csrf(req, res) { res.json({ csrfToken: getCsrfToken(req) }); }

async function verifyEmail(req, res) {
  const token = String(req.body?.token || req.query?.token || '');
  if (!token) throw AppError.badRequest('Token required.', 'validation');
  const r = await query(
    `UPDATE users SET email_verified=TRUE, account_status='active', email_verification_token_hash=NULL, email_verification_expires=NULL
     WHERE email_verification_token_hash=$1 AND email_verification_expires > NOW() RETURNING id`,
    [hashToken(token)],
  );
  if (r.rowCount === 0) throw AppError.badRequest('Invalid or expired token.', 'invalid_token');
  res.json({ ok: true });
}

async function forgotPassword(req, res) {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) throw AppError.badRequest('Invalid email.', 'validation');
  if (!emailConfigured()) throw AppError.notConfigured('Email provider is not configured.', 'not_configured');
  const r = await query(`SELECT id FROM users WHERE lower(email)=lower($1)`, [email]);
  // Always respond ok (don't reveal account existence)
  if (r.rows[0]) {
    const token = randomToken(32);
    await query(`UPDATE users SET password_reset_token_hash=$1, password_reset_expires=$2 WHERE id=$3`,
      [hashToken(token), new Date(Date.now() + 3600 * 1000), r.rows[0].id]);
    await sendPasswordReset(email, buildUrl('/reset-password', token)).catch(() => {});
  }
  res.json({ ok: true });
}

async function resetPassword(req, res) {
  const token = String(req.body?.token || '');
  const password = String(req.body?.password || '');
  if (!token || password.length < 8) throw AppError.badRequest('Invalid token or password.', 'validation');
  const password_hash = await hashPassword(password);
  const r = await query(
    `UPDATE users SET password_hash=$1, password_reset_token_hash=NULL, password_reset_expires=NULL
     WHERE password_reset_token_hash=$2 AND password_reset_expires > NOW() RETURNING id`,
    [password_hash, hashToken(token)],
  );
  if (r.rowCount === 0) throw AppError.badRequest('Invalid or expired token.', 'invalid_token');
  res.json({ ok: true });
}

async function changePassword(req, res) {
  const current = String(req.body?.currentPassword || '');
  const next = String(req.body?.newPassword || '');
  if (next.length < 8) throw AppError.badRequest('New password too short.', 'validation');
  const r = await query(`SELECT password_hash FROM users WHERE id=$1`, [req.user.id]);
  const ok = await verifyPassword(current, r.rows[0].password_hash);
  if (!ok) throw AppError.unauthorized('Current password incorrect.', 'invalid_credentials');
  const password_hash = await hashPassword(next);
  await query(`UPDATE users SET password_hash=$1 WHERE id=$2`, [password_hash, req.user.id]);
  res.json({ ok: true });
}

async function updateProfile(req, res) {
  const username = req.body?.username ? String(req.body.username).trim() : null;
  const email = req.body?.email ? String(req.body.email).trim().toLowerCase() : null;
  const updates = []; const params = []; let i = 1;
  if (username) {
    if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) throw AppError.badRequest('Invalid username.', 'validation');
    const dup = await query(`SELECT 1 FROM users WHERE lower(username)=lower($1) AND id<>$2`, [username, req.user.id]);
    if (dup.rowCount) throw AppError.badRequest('Username already in use.', 'conflict');
    updates.push(`username=$${i}`); params.push(username); i += 1;
  }
  if (email) {
    if (!EMAIL_RE.test(email)) throw AppError.badRequest('Invalid email.', 'validation');
    const dup = await query(`SELECT 1 FROM users WHERE lower(email)=lower($1) AND id<>$2`, [email, req.user.id]);
    if (dup.rowCount) throw AppError.badRequest('Email already in use.', 'conflict');
    updates.push(`email=$${i}`); params.push(email); i += 1;
  }
  if (updates.length === 0) throw AppError.badRequest('Nothing to update.', 'validation');
  params.push(req.user.id);
  const r = await query(`UPDATE users SET ${updates.join(',')} WHERE id=$${i} RETURNING *`, params);
  res.json({ user: safeUser(r.rows[0]) });
}

async function profile(req, res) {
  const u = req.user;
  const [history, downloads] = await Promise.all([
    query(`SELECT COUNT(*)::int AS c FROM download_history WHERE user_id=$1`, [u.id]),
    query(`SELECT platform, media_type, status, created_at, source_url FROM download_history WHERE user_id=$1 ORDER BY created_at DESC LIMIT 10`, [u.id]),
  ]);
  res.json({
    user: safeUser(u),
    account_status: u.account_status,
    joined_at: u.created_at,
    user_activity: { total_downloads: history.rows[0].c },
    download_history: downloads.rows,
  });
}

async function listSessions(req, res) {
  const r = await query(`SELECT sid, sess, expire FROM sessions WHERE sess->>'userId'=$1 ORDER BY expire DESC`, [req.user.id]);
  res.json({
    current: req.sessionID,
    sessions: r.rows.map((row) => ({ sid: row.sid, expire: row.expire, current: row.sid === req.sessionID })),
  });
}

async function revokeSession(req, res) {
  // only allow revoking own sessions
  const r = await query(`DELETE FROM sessions WHERE sid=$1 AND sess->>'userId'=$2`, [req.params.sid, req.user.id]);
  res.json({ ok: r.rowCount > 0 });
}

async function logoutAll(req, res) {
  await query(`DELETE FROM sessions WHERE sess->>'userId'=$1`, [req.user.id]);
  res.json({ ok: true });
}

module.exports = {
  register, login, logout, me, csrf, verifyEmail, forgotPassword, resetPassword, changePassword,
  updateProfile, profile, listSessions, revokeSession, logoutAll, parse, emailConfigured,
};
