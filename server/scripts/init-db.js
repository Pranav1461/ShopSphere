require('dotenv').config();
const { getDb, closeDb } = require('../database');

try {
  const db = getDb();
  const flagCount = db.prepare('SELECT COUNT(*) AS count FROM feature_flags').get().count;
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  console.log(`Database initialized successfully.`);
  console.log(`Feature flags seeded: ${flagCount}`);
  console.log(`Admin users present: ${userCount}`);
} catch (error) {
  console.error('Failed to initialize database:', error.message);
  process.exitCode = 1;
} finally {
  closeDb();
}
