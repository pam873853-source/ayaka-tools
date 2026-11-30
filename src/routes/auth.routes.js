'use strict';

const { Router } = require('express');
const c = require('../controllers/auth.controller');
const { requireAuth } = require('../middleware/auth.middleware');
const { authLimiter } = require('../middleware/rateLimit.middleware');

const router = Router();

// CSRF token
router.get('/csrf', c.csrf);

// auth mutations (CSRF protected globally + rate limited)
router.post('/register', authLimiter, c.register);
router.post('/login', authLimiter, c.login);
router.post('/logout', c.logout);
router.post('/verify-email', authLimiter, c.verifyEmail);
router.post('/forgot-password', authLimiter, c.forgotPassword);
router.post('/reset-password', authLimiter, c.resetPassword);

// authenticated
router.get('/me', requireAuth, c.me);
router.get('/profile', requireAuth, c.profile);
router.patch('/profile', requireAuth, c.updateProfile);
router.post('/change-password', requireAuth, c.changePassword);
router.get('/sessions', requireAuth, c.listSessions);
router.delete('/sessions/:sid', requireAuth, c.revokeSession);
router.post('/logout-all', requireAuth, c.logoutAll);

module.exports = router;
