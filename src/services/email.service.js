'use strict';

const { getEmailProvider } = require('../adapters/email.adapter');
const { env } = require('../config/env');

function emailConfigured() { return getEmailProvider().isConfigured(); }

async function sendVerificationEmail(to, verifyUrl) {
  const provider = getEmailProvider();
  if (!provider.isConfigured()) return { ok: false, code: 'not_configured' };
  return provider.send({
    to, subject: 'Verify your AYAKA SYNC email',
    text: `Verify your email: ${verifyUrl}`,
    html: `<p>Verify your email:</p><p><a href="${verifyUrl}">${verifyUrl}</a></p>`,
  });
}

async function sendPasswordReset(to, resetUrl) {
  const provider = getEmailProvider();
  if (!provider.isConfigured()) return { ok: false, code: 'not_configured' };
  return provider.send({
    to, subject: 'Reset your AYAKA SYNC password',
    text: `Reset your password: ${resetUrl}`,
    html: `<p>Reset your password:</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
  });
}

function buildUrl(path, token) {
  const base = env.APP_URL.replace(/\/+$/, '');
  return `${base}${path}?token=${encodeURIComponent(token)}`;
}

module.exports = { emailConfigured, sendVerificationEmail, sendPasswordReset, buildUrl };
