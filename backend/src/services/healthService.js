import * as defaultDb from '../config/database.js';

/**
 * Service responsible for reporting backend and database health.
 */
export function createHealthService(db = defaultDb) {
  return {
    async checkHealth() {
      await db.testDatabaseConnection();
      return {
        ok: true,
        engine: 'postgresql',
        database: db.getActiveDatabaseName()
      };
    }
  };
}

export const healthService = createHealthService();
