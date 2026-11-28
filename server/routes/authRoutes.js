const express = require('express');
const bcrypt = require('bcrypt');
const rateLimit = require('express-rate-limit');
const { getDb } = require('../database');
const { resolveAuthenticatedAdmin } = require('../middleware/auth');
const { ensureCsrfToken, verifyCsrf } = require('../middleware/csrf');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many login attempts. Please wait a few minutes before trying again.'
  }
});

/**
 * Issues a session-bound CSRF token.
 */
router.get('/csrf', (req, res) => {
  const csrfToken = ensureCsrfToken(req);
  res.json({ csrfToken });
});

/**
 * Returns the authenticated administrator profile (never includes password hashes).
 */
router.get('/me', (req, res) => {
  const admin = resolveAuthenticatedAdmin(req);
  if (!admin) {
    return res.status(401).json({
      authenticated: false,
      error: 'Not authenticated.'
    });
  }

  const csrfToken = ensureCsrfToken(req);
  return res.json({
    authenticated: true,
    user: admin,
    csrfToken
  });
});

/**
 * Authenticates an administrator with email + password against SQLite bcrypt hashes.
 */
router.post('/login', loginLimiter, verifyCsrf, async (req, res, next) => {
  try {
    const emailRaw = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!emailRaw || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    if (!password || password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
    }

    const db = getDb();
    const user = db
      .prepare('SELECT id, email, display_name, password_hash, role, created_at FROM users WHERE email = ?')
      .get(emailRaw);

    if (!user || user.role !== 'admin') {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const passwordValid = await bcrypt.compare(password, user.password_hash);
    if (!passwordValid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // Regenerate session ID on login to prevent session fixation attacks
    await new Promise((resolve, reject) => {
      req.session.regenerate((err) => {
        if (err) reject(err);
        else resolve();
      });
    });

    req.session.user = {
      id: user.id,
      email: user.email,
      displayName: user.display_name,
      role: user.role
    };
    const csrfToken = ensureCsrfToken(req);

    await new Promise((resolve, reject) => {
      req.session.save((err) => {
        if (err) reject(err);
        else resolve();
      });
    });

    return res.json({
      authenticated: true,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
        role: user.role,
        createdAt: user.created_at
      },
      csrfToken
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * Destroys the server-side session and clears the session cookie.
 */
router.post('/logout', verifyCsrf, (req, res, next) => {
  if (!req.session) {
    res.clearCookie('shopsphere.sid');
    return res.json({ ok: true });
  }

  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('shopsphere.sid', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/'
    });
    return res.json({ ok: true });
  });
});

module.exports = router;
