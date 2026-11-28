const { getDb } = require('../database');

/**
 * Verifies that the current request has a valid authenticated admin session
 * and that the user still exists in SQLite with the 'admin' role.
 */
function resolveAuthenticatedAdmin(req) {
  const sessionUser = req.session?.user;
  if (!sessionUser || !sessionUser.id) {
    return null;
  }

  const db = getDb();
  const user = db
    .prepare('SELECT id, email, display_name, role, created_at FROM users WHERE id = ?')
    .get(sessionUser.id);

  if (!user || user.role !== 'admin') {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    displayName: user.display_name,
    role: user.role,
    createdAt: user.created_at
  };
}

/**
 * API authentication & authorization middleware.
 * Protects all admin endpoints with HTTP 401/403 responses.
 */
function requireAdminApi(req, res, next) {
  const sessionUser = req.session?.user;
  if (!sessionUser) {
    return res.status(401).json({
      error: 'Authentication required. Please sign in as an administrator.'
    });
  }

  const admin = resolveAuthenticatedAdmin(req);
  if (!admin) {
    return res.status(403).json({
      error: 'Administrator privileges are required for this action.'
    });
  }

  req.adminUser = admin;
  return next();
}

/**
 * Page-level authentication guard for protected admin HTML routes.
 * Redirects unauthenticated visitors to the admin login page on the server.
 */
function requireAdminPage(req, res, next) {
  const admin = resolveAuthenticatedAdmin(req);
  if (!admin) {
    return res.redirect(302, '/admin/login');
  }
  req.adminUser = admin;
  return next();
}

module.exports = {
  resolveAuthenticatedAdmin,
  requireAdminApi,
  requireAdminPage
};
