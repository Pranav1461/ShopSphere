const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const session = require('express-session');

const DEFAULT_DB_PATH = path.resolve(__dirname, 'database', 'shopsphere.db');

/**
 * Default definitions for the six ShopSphere feature flags.
 * Only inserted when a flag_key does not already exist in SQLite.
 */
const DEFAULT_FLAGS = [
  {
    flag_key: 'dark_mode',
    name: 'Dark Mode',
    description: 'Applies the midnight dark color scheme across the customer storefront without requiring a page reload.',
    category: 'Appearance',
    enabled: 0,
    default_enabled: 0
  },
  {
    flag_key: 'wishlist',
    name: 'Wishlist',
    description: 'Displays wishlist heart controls on product cards and enables saving items to a personal wishlist.',
    category: 'Shopping',
    enabled: 1,
    default_enabled: 1
  },
  {
    flag_key: 'flash_sale',
    name: 'Flash Sale',
    description: 'Shows the seasonal promotional banner above the storefront hero and highlights promotional pricing.',
    category: 'Promotions',
    enabled: 1,
    default_enabled: 1
  },
  {
    flag_key: 'ai_assistant',
    name: 'AI Assistant',
    description: 'Enables the simulated rule-based shopping assistant widget for product discovery and store FAQs.',
    category: 'Support',
    enabled: 1,
    default_enabled: 1
  },
  {
    flag_key: 'new_product_layout',
    name: 'New Product Layout',
    description: 'Switches the storefront catalog between the standard 4-column card grid and a horizontal editorial showcase layout.',
    category: 'Layout',
    enabled: 0,
    default_enabled: 0
  },
  {
    flag_key: 'recommendations',
    name: 'Recommendations',
    description: 'Controls visibility of the curated Recommended for You product section on the customer storefront.',
    category: 'Merchandising',
    enabled: 1,
    default_enabled: 1
  }
];

let dbInstance = null;

/**
 * Resolves the configured SQLite database file path.
 */
function resolveDbPath() {
  const configured = process.env.DB_PATH;
  if (!configured) return DEFAULT_DB_PATH;
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
}

/**
 * Opens (or returns the cached) SQLite database connection,
 * applies schema.sql, and seeds default feature flags idempotently.
 */
function getDb() {
  if (dbInstance) return dbInstance;

  const dbPath = resolveDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  const schemaSql = fs.readFileSync(
    path.resolve(__dirname, 'database', 'schema.sql'),
    'utf8'
  );
  db.exec(schemaSql);

  const insertFlag = db.prepare(`
    INSERT OR IGNORE INTO feature_flags (
      flag_key, name, description, category, enabled, default_enabled
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const flag of DEFAULT_FLAGS) {
    insertFlag.run(
      flag.flag_key,
      flag.name,
      flag.description,
      flag.category,
      flag.enabled,
      flag.default_enabled
    );
  }

  dbInstance = db;
  return dbInstance;
}

/**
 * Closes the active database connection (used during clean shutdown or tests).
 */
function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

/**
 * SQLite-backed session store for express-session.
 * Ensures sessions persist cleanly and are genuinely invalidated on logout or expiry.
 */
class SQLiteSessionStore extends session.Store {
  constructor(db, options = {}) {
    super();
    this.db = db;
    this.ttlMs = options.ttlMs || 1000 * 60 * 60 * 4; // 4 hours default

    this.stmtGet = db.prepare('SELECT sess, expired FROM sessions WHERE sid = ?');
    this.stmtSet = db.prepare(`
      INSERT INTO sessions (sid, sess, expired)
      VALUES (?, ?, ?)
      ON CONFLICT(sid) DO UPDATE SET sess = excluded.sess, expired = excluded.expired
    `);
    this.stmtDestroy = db.prepare('DELETE FROM sessions WHERE sid = ?');
    this.stmtTouch = db.prepare('UPDATE sessions SET expired = ? WHERE sid = ?');
    this.stmtPrune = db.prepare('DELETE FROM sessions WHERE expired <= ?');

    // Periodically remove expired sessions without blocking event loop shutdown
    this.pruneInterval = setInterval(() => {
      try {
        this.stmtPrune.run(Date.now());
      } catch {
        // Ignore pruning errors if DB is closing
      }
    }, 1000 * 60 * 15);
    if (typeof this.pruneInterval.unref === 'function') {
      this.pruneInterval.unref();
    }
  }

  get(sid, callback) {
    try {
      const row = this.stmtGet.get(sid);
      if (!row) return callback(null, null);
      if (row.expired <= Date.now()) {
        this.stmtDestroy.run(sid);
        return callback(null, null);
      }
      return callback(null, JSON.parse(row.sess));
    } catch (err) {
      return callback(err);
    }
  }

  set(sid, sess, callback) {
    try {
      const maxAge = sess?.cookie?.maxAge;
      const expired = Date.now() + (typeof maxAge === 'number' ? maxAge : this.ttlMs);
      this.stmtSet.run(sid, JSON.stringify(sess), expired);
      callback?.(null);
    } catch (err) {
      callback?.(err);
    }
  }

  destroy(sid, callback) {
    try {
      this.stmtDestroy.run(sid);
      callback?.(null);
    } catch (err) {
      callback?.(err);
    }
  }

  touch(sid, sess, callback) {
    try {
      const maxAge = sess?.cookie?.maxAge;
      const expired = Date.now() + (typeof maxAge === 'number' ? maxAge : this.ttlMs);
      this.stmtTouch.run(expired, sid);
      callback?.(null);
    } catch (err) {
      callback?.(err);
    }
  }
}

module.exports = {
  getDb,
  closeDb,
  SQLiteSessionStore,
  DEFAULT_FLAGS
};
