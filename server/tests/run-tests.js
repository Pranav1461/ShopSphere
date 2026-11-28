const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const bcrypt = require('bcrypt');

const tempDbPath = path.join(os.tmpdir(), `shopsphere-test-${Date.now()}.db`);
process.env.DB_PATH = tempDbPath;
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-session-secret-for-automated-suite-12345';

const { createApp } = require('../app');
const { getDb, closeDb } = require('../database');

let server;
let baseUrl;

function extractCookies(setCookieHeaders) {
  if (!Array.isArray(setCookieHeaders)) return '';
  return setCookieHeaders.map((c) => c.split(';')[0]).join('; ');
}

test.before(async () => {
  const db = getDb();
  const passwordHash = await bcrypt.hash('TestAdmin!2026', 10);
  db.prepare(
    'INSERT INTO users (email, display_name, password_hash, role) VALUES (?, ?, ?, ?)'
  ).run('admin@test.local', 'Test Admin', passwordHash, 'admin');

  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  closeDb();
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${tempDbPath}${suffix}`;
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
});

test('Security: unauthenticated access to /admin redirects and /api/admin/* returns 401', async () => {
  const pageRes = await fetch(`${baseUrl}/admin`, { redirect: 'manual' });
  assert.equal(pageRes.status, 302);
  assert.equal(pageRes.headers.get('location'), '/admin/login');

  const apiRes = await fetch(`${baseUrl}/api/admin/flags`);
  assert.equal(apiRes.status, 401);

  const overviewRes = await fetch(`${baseUrl}/api/admin/overview`);
  assert.equal(overviewRes.status, 401);

  const activityRes = await fetch(`${baseUrl}/api/admin/activity`);
  assert.equal(activityRes.status, 401);
});

test('Public API exposes only minimal boolean flags without admin metadata', async () => {
  const res = await fetch(`${baseUrl}/api/public/flags`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(typeof data.flags, 'object');
  assert.equal(Object.keys(data.flags).length, 6);
  assert.equal(data.flags.dark_mode, false);
  assert.equal(data.flags.wishlist, true);
  assert.equal(data.user, undefined);
  assert.equal(data.adminEmail, undefined);
});

test('Full authenticated admin lifecycle: login, CSRF, flag toggle, activity log, reset, logout', async () => {
  // 1. Fetch CSRF token
  const csrfRes = await fetch(`${baseUrl}/api/auth/csrf`);
  assert.equal(csrfRes.status, 200);
  let cookie = extractCookies(csrfRes.headers.getSetCookie());
  const { csrfToken: initialCsrf } = await csrfRes.json();
  assert.ok(initialCsrf);

  // 2. Reject missing CSRF on login
  const noCsrfRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ email: 'admin@test.local', password: 'TestAdmin!2026' })
  });
  assert.equal(noCsrfRes.status, 403);

  // 3. Reject invalid password
  const badLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': initialCsrf,
      Cookie: cookie
    },
    body: JSON.stringify({ email: 'admin@test.local', password: 'WrongPassword123' })
  });
  assert.equal(badLoginRes.status, 401);

  // 4. Valid login sets HttpOnly cookie and returns safe user object
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': initialCsrf,
      Cookie: cookie
    },
    body: JSON.stringify({ email: 'admin@test.local', password: 'TestAdmin!2026' })
  });
  assert.equal(loginRes.status, 200);
  const setCookies = loginRes.headers.getSetCookie();
  assert.ok(setCookies.some((c) => c.includes('HttpOnly') && c.includes('SameSite=Lax')));
  cookie = extractCookies(setCookies);

  const loginData = await loginRes.json();
  assert.equal(loginData.authenticated, true);
  assert.equal(loginData.user.email, 'admin@test.local');
  assert.equal(loginData.user.password_hash, undefined);
  const csrfToken = loginData.csrfToken;

  // 5. Protected /admin HTML is now accessible (200)
  const adminHtmlRes = await fetch(`${baseUrl}/admin`, {
    headers: { Cookie: cookie },
    redirect: 'manual'
  });
  assert.equal(adminHtmlRes.status, 200);

  // 6. Toggle dark_mode ON
  const toggleRes = await fetch(`${baseUrl}/api/admin/flags/dark_mode`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
      Cookie: cookie
    },
    body: JSON.stringify({ enabled: true })
  });
  assert.equal(toggleRes.status, 200);
  const toggleData = await toggleRes.json();
  assert.equal(toggleData.flag.enabled, true);

  // 7. Verify public flags reflect change immediately
  const publicAfter = await (await fetch(`${baseUrl}/api/public/flags`)).json();
  assert.equal(publicAfter.flags.dark_mode, true);

  // 8. Validate invalid payload returns 400
  const invalidPayloadRes = await fetch(`${baseUrl}/api/admin/flags/dark_mode`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
      Cookie: cookie
    },
    body: JSON.stringify({ enabled: 'yes' })
  });
  assert.equal(invalidPayloadRes.status, 400);

  // 9. Activity log recorded genuine change
  const activityData = await (
    await fetch(`${baseUrl}/api/admin/activity`, { headers: { Cookie: cookie } })
  ).json();
  assert.equal(activityData.logs.length, 1);
  assert.equal(activityData.logs[0].flagKey, 'dark_mode');
  assert.equal(activityData.logs[0].previousValue, false);
  assert.equal(activityData.logs[0].newValue, true);

  // 10. Reset all flags restores dark_mode back to false
  const resetRes = await fetch(`${baseUrl}/api/admin/flags/reset`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
      Cookie: cookie
    },
    body: JSON.stringify({})
  });
  assert.equal(resetRes.status, 200);
  const resetData = await resetRes.json();
  assert.equal(resetData.changedCount, 1);

  const publicReset = await (await fetch(`${baseUrl}/api/public/flags`)).json();
  assert.equal(publicReset.flags.dark_mode, false);

  // 11. ETag / 304 Not Modified on /api/public/flags
  const publicRes = await fetch(`${baseUrl}/api/public/flags`);
  const etag = publicRes.headers.get('etag');
  assert.ok(etag);
  const notModifiedRes = await fetch(`${baseUrl}/api/public/flags`, {
    headers: { 'If-None-Match': etag }
  });
  assert.equal(notModifiedRes.status, 304);

  // 12. Change password flow (rejects bad current password, succeeds with valid, restores original)
  const badPwRes = await fetch(`${baseUrl}/api/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
      Cookie: cookie
    },
    body: JSON.stringify({ currentPassword: 'WrongCurrentPassword', newPassword: 'NewAdminPass!2026' })
  });
  assert.equal(badPwRes.status, 401);

  const changePwRes = await fetch(`${baseUrl}/api/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
      Cookie: cookie
    },
    body: JSON.stringify({ currentPassword: 'TestAdmin!2026', newPassword: 'NewAdminPass!2026' })
  });
  assert.equal(changePwRes.status, 200);

  // 13. Logout invalidates session
  const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
      Cookie: cookie
    },
    body: JSON.stringify({})
  });
  assert.equal(logoutRes.status, 200);

  const postLogoutMe = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: cookie }
  });
  assert.equal(postLogoutMe.status, 401);
});
