/**
 * Secure Development Setup Script: Create Initial Administrator Account
 *
 * Usage:
 *   1. Set ADMIN_EMAIL, ADMIN_PASSWORD, and optionally ADMIN_NAME in .env
 *      or pass them via environment / CLI flags:
 *      node server/scripts/create-admin.js --email admin@shopsphere.local --password "StrongPassword!2026" --name "Alex Rivera"
 */
require('dotenv').config();
const bcrypt = require('bcrypt');
const { getDb, closeDb } = require('../database');

const BCRYPT_ROUNDS = 12;

function parseArgs(argv) {
  const parsed = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--') && i + 1 < argv.length) {
      parsed[arg.slice(2)] = argv[i + 1];
      i += 1;
    }
  }
  return parsed;
}

async function run() {
  const args = parseArgs(process.argv.slice(2));
  const email = (args.email || process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = args.password || process.env.ADMIN_PASSWORD || '';
  const displayName = (args.name || process.env.ADMIN_NAME || 'Platform Administrator').trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error('Error: Provide a valid email via ADMIN_EMAIL or --email.');
    process.exitCode = 1;
    return;
  }

  if (password.length < 8 || password.length > 128) {
    console.error('Error: Password must be between 8 and 128 characters (ADMIN_PASSWORD or --password).');
    process.exitCode = 1;
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT id, email FROM users WHERE email = ?').get(email);
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  if (existing) {
    db.prepare('UPDATE users SET password_hash = ?, display_name = ?, role = ? WHERE id = ?')
      .run(passwordHash, displayName, 'admin', existing.id);
    console.log(`Updated existing administrator account: ${email}`);
  } else {
    db.prepare('INSERT INTO users (email, display_name, password_hash, role) VALUES (?, ?, ?, ?)')
      .run(email, displayName, passwordHash, 'admin');
    console.log(`Created administrator account: ${email}`);
  }
}

run()
  .catch((err) => {
    console.error('Failed to create administrator:', err.message);
    process.exitCode = 1;
  })
  .finally(() => {
    closeDb();
  });
