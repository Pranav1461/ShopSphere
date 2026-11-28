const EventEmitter = require('node:events');
const { getDb } = require('../database');

const VALID_FLAG_KEY_PATTERN = /^[a-z0-9_]{2,48}$/;
const flagEvents = new EventEmitter();
flagEvents.setMaxListeners(100);

/**
 * Formats a raw database row from feature_flags into a clean API object.
 */
function mapFlagRow(row) {
  return {
    id: row.id,
    flagKey: row.flag_key,
    name: row.name,
    description: row.description,
    category: row.category,
    enabled: Boolean(row.enabled),
    defaultEnabled: Boolean(row.default_enabled),
    updatedAt: row.updated_at,
    updatedByEmail: row.updated_by_email || null
  };
}

/**
 * Formats a raw database row from activity_logs into a clean API object.
 */
function mapActivityRow(row) {
  return {
    id: row.id,
    adminId: row.admin_id,
    adminEmail: row.admin_email,
    flagKey: row.flag_key,
    featureName: row.feature_name,
    previousValue: Boolean(row.previous_value),
    newValue: Boolean(row.new_value),
    actionType: row.action_type,
    createdAt: row.created_at
  };
}

/**
 * Public configuration endpoint payload.
 * Returns only the boolean flag states and latest update timestamp needed by the storefront.
 */
function getPublicFlags() {
  const db = getDb();
  const rows = db
    .prepare('SELECT flag_key, enabled, updated_at FROM feature_flags ORDER BY id ASC')
    .all();

  const flags = {};
  let latestUpdatedAt = null;

  for (const row of rows) {
    flags[row.flag_key] = Boolean(row.enabled);
    if (!latestUpdatedAt || row.updated_at > latestUpdatedAt) {
      latestUpdatedAt = row.updated_at;
    }
  }

  return {
    flags,
    updatedAt: latestUpdatedAt
  };
}

/**
 * Admin listing of all feature flags with optional search, category, and status filters.
 */
function getAllFlagsAdmin(filters = {}) {
  const db = getDb();
  const conditions = [];
  const params = [];

  const search = typeof filters.search === 'string' ? filters.search.trim().toLowerCase() : '';
  const category = typeof filters.category === 'string' ? filters.category.trim() : '';
  const status = typeof filters.status === 'string' ? filters.status.trim().toLowerCase() : '';

  if (search) {
    conditions.push('(LOWER(f.name) LIKE ? OR LOWER(f.flag_key) LIKE ? OR LOWER(f.description) LIKE ?)');
    const likeTerm = `%${search}%`;
    params.push(likeTerm, likeTerm, likeTerm);
  }

  if (category && category !== 'all') {
    conditions.push('f.category = ?');
    params.push(category);
  }

  if (status === 'enabled') {
    conditions.push('f.enabled = 1');
  } else if (status === 'disabled') {
    conditions.push('f.enabled = 0');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT f.*, u.email AS updated_by_email
    FROM feature_flags f
    LEFT JOIN users u ON f.updated_by = u.id
    ${whereClause}
    ORDER BY f.id ASC
  `;

  const rows = db.prepare(sql).all(...params);
  return rows.map(mapFlagRow);
}

/**
 * Updates a single feature flag and records an immutable activity log entry
 * when the flag state changes.
 */
function updateFlag(flagKey, enabled, adminUser) {
  if (typeof flagKey !== 'string' || !VALID_FLAG_KEY_PATTERN.test(flagKey)) {
    const err = new Error('Invalid feature flag identifier.');
    err.statusCode = 400;
    throw err;
  }

  if (typeof enabled !== 'boolean') {
    const err = new Error('The "enabled" field must be a boolean.');
    err.statusCode = 400;
    throw err;
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM feature_flags WHERE flag_key = ?')
    .get(flagKey);

  if (!existing) {
    const err = new Error(`Feature flag "${flagKey}" was not found.`);
    err.statusCode = 404;
    throw err;
  }

  const nextInt = enabled ? 1 : 0;
  const prevInt = existing.enabled ? 1 : 0;
  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      UPDATE feature_flags
      SET enabled = ?, updated_at = ?, updated_by = ?
      WHERE flag_key = ?
    `).run(nextInt, now, adminUser.id, flagKey);

    if (prevInt !== nextInt) {
      db.prepare(`
        INSERT INTO activity_logs (
          admin_id, admin_email, flag_key, feature_name, previous_value, new_value, action_type, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'toggle', ?)
      `).run(
        adminUser.id,
        adminUser.email,
        existing.flag_key,
        existing.name,
        prevInt,
        nextInt,
        now
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updatedRow = db
    .prepare(`
      SELECT f.*, u.email AS updated_by_email
      FROM feature_flags f
      LEFT JOIN users u ON f.updated_by = u.id
      WHERE f.flag_key = ?
    `)
    .get(flagKey);

  if (prevInt !== nextInt) {
    flagEvents.emit('updated', getPublicFlags());
  }

  return {
    flag: mapFlagRow(updatedRow),
    flags: getAllFlagsAdmin(),
    changed: prevInt !== nextInt
  };
}

/**
 * Resets all feature flags back to their default_enabled value in SQLite
 * and logs genuine changes in activity_logs.
 */
function resetAllFlags(adminUser) {
  const db = getDb();
  const allRows = db.prepare('SELECT * FROM feature_flags ORDER BY id ASC').all();
  const now = new Date().toISOString();
  let changedCount = 0;

  db.exec('BEGIN IMMEDIATE');
  try {
    const updateStmt = db.prepare(`
      UPDATE feature_flags
      SET enabled = ?, updated_at = ?, updated_by = ?
      WHERE flag_key = ?
    `);
    const insertLogStmt = db.prepare(`
      INSERT INTO activity_logs (
        admin_id, admin_email, flag_key, feature_name, previous_value, new_value, action_type, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'reset', ?)
    `);

    for (const row of allRows) {
      if (row.enabled !== row.default_enabled) {
        changedCount += 1;
        updateStmt.run(row.default_enabled, now, adminUser.id, row.flag_key);
        insertLogStmt.run(
          adminUser.id,
          adminUser.email,
          row.flag_key,
          row.name,
          row.enabled,
          row.default_enabled,
          now
        );
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  if (changedCount > 0) {
    flagEvents.emit('updated', getPublicFlags());
  }

  return {
    flags: getAllFlagsAdmin(),
    changedCount
  };
}

/**
 * Computes real-time summary metrics and recent activity for the Admin Overview.
 */
function getOverviewStats() {
  const db = getDb();
  const flags = getAllFlagsAdmin();
  const totalFlags = flags.length;
  const enabledFlags = flags.filter((f) => f.enabled).length;
  const disabledFlags = totalFlags - enabledFlags;

  const latestRow = db
    .prepare('SELECT MAX(updated_at) AS last_updated_at FROM feature_flags')
    .get();

  const categoryMap = new Map();
  for (const flag of flags) {
    const current = categoryMap.get(flag.category) || {
      category: flag.category,
      total: 0,
      enabled: 0,
      disabled: 0
    };
    current.total += 1;
    if (flag.enabled) current.enabled += 1;
    else current.disabled += 1;
    categoryMap.set(flag.category, current);
  }

  const recentActivity = getActivityLogs({ limit: 6 });

  return {
    totalFlags,
    enabledFlags,
    disabledFlags,
    lastUpdatedAt: latestRow?.last_updated_at || null,
    categoryBreakdown: Array.from(categoryMap.values()),
    recentActivity,
    flags
  };
}

/**
 * Retrieves genuine configuration audit logs with optional search and filtering.
 */
function getActivityLogs(filters = {}) {
  const db = getDb();
  const conditions = [];
  const params = [];

  const search = typeof filters.search === 'string' ? filters.search.trim().toLowerCase() : '';
  const flagKey = typeof filters.flagKey === 'string' ? filters.flagKey.trim() : '';
  const actionType = typeof filters.actionType === 'string' ? filters.actionType.trim() : '';
  const limitRaw = Number.parseInt(filters.limit, 10);
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 200) : 100;

  if (search) {
    conditions.push('(LOWER(admin_email) LIKE ? OR LOWER(flag_key) LIKE ? OR LOWER(feature_name) LIKE ?)');
    const likeTerm = `%${search}%`;
    params.push(likeTerm, likeTerm, likeTerm);
  }

  if (flagKey && flagKey !== 'all') {
    conditions.push('flag_key = ?');
    params.push(flagKey);
  }

  if (actionType && actionType !== 'all') {
    conditions.push('action_type = ?');
    params.push(actionType);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT *
    FROM activity_logs
    ${whereClause}
    ORDER BY created_at DESC, id DESC
    LIMIT ?
  `;
  params.push(limit);

  const rows = db.prepare(sql).all(...params);
  return rows.map(mapActivityRow);
}

/**
 * Returns default flag configuration metadata for the Settings view.
 */
function getDefaultFlagConfig() {
  const flags = getAllFlagsAdmin();
  return flags.map((flag) => ({
    flagKey: flag.flagKey,
    name: flag.name,
    category: flag.category,
    defaultEnabled: flag.defaultEnabled,
    currentEnabled: flag.enabled
  }));
}

module.exports = {
  flagEvents,
  getPublicFlags,
  getAllFlagsAdmin,
  updateFlag,
  resetAllFlags,
  getOverviewStats,
  getActivityLogs,
  getDefaultFlagConfig
};
