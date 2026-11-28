const crypto = require('node:crypto');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Ensures a cryptographic CSRF token is bound to the current server-side session.
 */
function ensureCsrfToken(req) {
  if (!req.session) {
    throw new Error('Session middleware must run before CSRF token generation.');
  }
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  return req.session.csrfToken;
}

/**
 * Middleware that validates the X-CSRF-Token header (or _csrf body field)
 * against the server-side session token using constant-time comparison.
 */
function verifyCsrf(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const expected = req.session?.csrfToken;
  const provided = req.get('x-csrf-token') || (req.body && req.body._csrf);

  if (typeof expected !== 'string' || typeof provided !== 'string' || !expected || !provided) {
    return res.status(403).json({
      error: 'Invalid or missing CSRF token. Refresh the page and try again.'
    });
  }

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');

  if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    return res.status(403).json({
      error: 'CSRF token mismatch. Refresh the page and try again.'
    });
  }

  return next();
}

module.exports = {
  ensureCsrfToken,
  verifyCsrf
};
