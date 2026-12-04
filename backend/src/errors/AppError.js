/**
 * Base operational error with HTTP status code and optional custom response payload.
 */
export class AppError extends Error {
  constructor(message, statusCode = 500, options = {}) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = options.code || null;
    this.details = options.details || null;
    this.payload = options.payload || null;
    this.isOperational = true;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(message, options = {}) {
    super(message, 400, { code: 'VALIDATION_ERROR', ...options });
  }
}

export class NotFoundError extends AppError {
  constructor(message, options = {}) {
    super(message, 404, { code: 'NOT_FOUND', ...options });
  }
}

export class DatabaseError extends AppError {
  constructor(message, options = {}) {
    super(message, options.statusCode || 500, { code: 'DATABASE_ERROR', ...options });
  }
}
