import { createApp } from './src/app.js';
import { closeDatabase, initializeDatabase } from './src/config/database.js';
import { env } from './src/config/env.js';
import { logger } from './src/utils/logger.js';

async function startServer() {
  try {
    await initializeDatabase();
  } catch (err) {
    logger.warn('PostgreSQL auto-init skipped or failed during startup', { err });
  }

  const app = createApp();
  const server = app.listen(env.port, env.host, () => {
    logger.info(`Smart Attendance PostgreSQL API listening on http://${env.host}:${env.port}`);
  });

  server.on('error', (err) => {
    logger.error('HTTP server failed to start', { err });
    process.exit(1);
  });

  const shutdown = (signal) => {
    logger.info(`Received ${signal}; shutting down gracefully`);
    server.close(async (closeErr) => {
      if (closeErr) {
        logger.error('Error closing HTTP server', { err: closeErr });
      }
      try {
        await closeDatabase();
      } catch (dbErr) {
        logger.error('Error closing PostgreSQL pool', { err: dbErr });
      }
      process.exit(closeErr ? 1 : 0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', {
    err: reason instanceof Error ? reason : new Error(String(reason))
  });
});

startServer();
