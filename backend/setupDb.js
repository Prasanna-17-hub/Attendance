import { closeDatabase, getActiveDatabaseName, initializeDatabase, query } from './src/config/database.js';
import { logger } from './src/utils/logger.js';

try {
  await initializeDatabase();
  const { rows } = await query('SELECT COUNT(*)::int AS count FROM students');
  logger.info(
    `Setup complete in "${getActiveDatabaseName()}". Students in roster: ${rows[0].count}`
  );
} catch (err) {
  logger.error('Database initialization failed', { err });
  process.exitCode = 1;
} finally {
  await closeDatabase().catch(() => {});
}
