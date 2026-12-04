import { initializeDatabase, pool } from './db.js';

try {
  await initializeDatabase();
  const { rows } = await pool.query('SELECT COUNT(*)::int AS count FROM students');
  console.log(`Setup complete. Students in roster: ${rows[0].count}`);
} catch (err) {
  console.error('Database initialization failed:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
