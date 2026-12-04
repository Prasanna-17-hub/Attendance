import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { notFoundHandler } from './middlewares/notFoundHandler.js';
import { requestLogger } from './middlewares/requestLogger.js';
import { securityHeaders } from './middlewares/securityHeaders.js';
import { createApiRouter } from './routes/index.js';

/**
 * Constructs and configures the Express application instance.
 * Accepts optional service overrides for testing.
 */
export function createApp({ services = {} } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(cors({ origin: env.corsOrigin }));
  app.use(express.json({ limit: env.jsonBodyLimit }));
  app.use(requestLogger);

  app.use('/api', createApiRouter(services));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
