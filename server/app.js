require('dotenv').config();
const crypto = require('node:crypto');
const path = require('node:path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');

const { getDb, SQLiteSessionStore } = require('./database');
const { requireAdminPage, resolveAuthenticatedAdmin } = require('./middleware/auth');
const authRoutes = require('./routes/authRoutes');
const featureFlagRoutes = require('./routes/featureFlagRoutes');
const adminRoutes = require('./routes/adminRoutes');
const publicRoutes = require('./routes/publicRoutes');

const CLIENT_DIR = path.resolve(__dirname, '..', 'client');
const DEV_FALLBACK_SECRET = 'shopsphere-dev-session-secret-change-in-env';

function resolveSessionSecret(isProd) {
  const configured = process.env.SESSION_SECRET;
  const isPlaceholder =
    !configured ||
    configured === DEV_FALLBACK_SECRET ||
    configured === 'replace-with-a-long-random-secret-key-at-least-32-chars' ||
    configured.length < 32;

  if (isProd && isPlaceholder) {
    console.warn(
      'Security Warning: SESSION_SECRET is missing or too short for production. Generating an ephemeral cryptographic secret for this process.'
    );
    return crypto.randomBytes(48).toString('hex');
  }

  return configured || DEV_FALLBACK_SECRET;
}

function createApp() {
  const db = getDb();
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';
  const sessionSecret = resolveSessionSecret(isProd);

  app.set('trust proxy', 1);

  // Security headers with CSP allowing self-hosted assets and Google Fonts
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          frameSrc: ["'self'"],
          frameAncestors: ["'self'"]
        }
      },
      crossOriginEmbedderPolicy: false
    })
  );

  app.use(express.json({ limit: '64kb' }));
  app.use(express.urlencoded({ extended: false, limit: '32kb' }));

  const sessionTtlMs = 1000 * 60 * 60 * 4; // 4 hours
  app.use(
    session({
      name: 'shopsphere.sid',
      secret: sessionSecret,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      store: new SQLiteSessionStore(db, { ttlMs: sessionTtlMs }),
      cookie: {
        httpOnly: true,
        secure: isProd,
        sameSite: 'lax',
        maxAge: sessionTtlMs,
        path: '/'
      }
    })
  );

  // API Routes
  app.use('/api/auth', authRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/admin/flags', featureFlagRoutes);
  app.use('/api/admin', adminRoutes);

  // Return 404 JSON for unknown API endpoints
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Admin Login Page (redirect to dashboard if already authenticated)
  app.get(['/admin/login', '/admin/login.html'], (req, res) => {
    const admin = resolveAuthenticatedAdmin(req);
    if (admin) {
      return res.redirect(302, '/admin');
    }
    return res.sendFile(path.join(CLIENT_DIR, 'admin', 'login.html'));
  });

  // Protected Admin Dashboard HTML routes (server-enforced authentication)
  app.get(['/admin', '/admin/', '/admin/index.html'], requireAdminPage, (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(CLIENT_DIR, 'admin', 'index.html'));
  });

  // Customer Storefront entry routes
  app.get(['/', '/store', '/store/', '/store/index.html'], (req, res) => {
    res.sendFile(path.join(CLIENT_DIR, 'store', 'index.html'));
  });

  // Static assets (CSS, JS, product images, favicon)
  app.get('/favicon.ico', (req, res) => {
    res.sendFile(path.join(CLIENT_DIR, 'assets', 'favicon.svg'));
  });
  app.use('/css', express.static(path.join(CLIENT_DIR, 'css')));
  app.use('/js', express.static(path.join(CLIENT_DIR, 'js')));
  app.use('/assets', express.static(path.join(CLIENT_DIR, 'assets')));

  // Fallback 404 for unknown pages
  app.use((req, res) => {
    res.status(404).send('Not Found');
  });

  // Centralized error handler
  app.use((err, req, res, next) => {
    const status = err.statusCode || 500;
    if (status >= 500) {
      console.error('Server error:', err);
    }
    if (req.path.startsWith('/api/')) {
      return res.status(status).json({
        error: status >= 500 ? 'Internal server error.' : err.message
      });
    }
    return res.status(status).send(status >= 500 ? 'Internal server error.' : err.message);
  });

  return app;
}

if (require.main === module) {
  const port = Number.parseInt(process.env.PORT, 10) || 3000;
  const app = createApp();
  app.listen(port, () => {
    console.log(`ShopSphere server running at http://localhost:${port}`);
    console.log(`  Storefront: http://localhost:${port}/`);
    console.log(`  Admin Login: http://localhost:${port}/admin/login`);
  });
}

module.exports = { createApp };
