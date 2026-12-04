import { env } from '../config/env.js';
import { AppError } from '../errors/AppError.js';
import { logger } from '../utils/logger.js';

const PG_ERROR_MAP = Object.freeze({
  '23503': { statusCode: 404, message: 'Referenced student record was not found' },
  '23505': { statusCode: 409, message: 'Duplicate record conflict' },
  '22001': { statusCode: 400, message: 'Input exceeds maximum allowed field length' },
  '22007': { statusCode: 400, message: 'Invalid date or timestamp format' },
  '22008': { statusCode: 400, message: 'Date or timestamp value is out of range' },
  '23514': { statusCode: 400, message: 'Input violates database check constraint' },
  '28P01': { statusCode: 503, message: 'Database authentication failed' },
  '3D000': { statusCode: 503, message: 'Target database does not exist' },
  ECONNREFUSED: { statusCode: 503, message: 'Database service unavailable' }
});

/**
 * Global Express error handling middleware.
 */
export function errorHandler(err, req, res, _next) {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON payload' });
  }

  if (err instanceof AppError) {
    if (err.payload) {
      return res.status(err.statusCode).json(err.payload);
    }
    return res.status(err.statusCode).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {})
    });
  }

  const mappedPgError = PG_ERROR_MAP[err?.code];
  if (mappedPgError) {
    logger.warn('Mapped database error in request', {
      method: req.method,
      path: req.originalUrl,
      code: err.code
    });
    return res.status(mappedPgError.statusCode).json({ error: mappedPgError.message });
  }

  logger.error('Unhandled request error', {
    method: req.method,
    path: req.originalUrl,
    err
  });

  const message = env.isProduction ? 'Internal server error' : err?.message || 'Internal server error';
  return res.status(500).json({ error: message });
}
