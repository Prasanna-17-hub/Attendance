import { DATE_REGEX } from '../constants/attendance.js';
import { ValidationError } from '../errors/AppError.js';

/**
 * Validates YYYY-MM-DD format and ensures the calendar date actually exists (e.g. rejects 2026-02-30).
 */
export function isValidDateString(value) {
  if (typeof value !== 'string') {
    return false;
  }

  const trimmed = value.trim();
  if (!DATE_REGEX.test(trimmed)) {
    return false;
  }

  const [year, month, day] = trimmed.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));

  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

/**
 * Parses and validates a YYYY-MM-DD date string or throws ValidationError.
 */
export function requireValidDateString(value, errorMessage = 'Valid date (YYYY-MM-DD) is required') {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!isValidDateString(trimmed)) {
    throw new ValidationError(errorMessage);
  }
  return trimmed;
}

/**
 * Converts an optional ISO string or Date into a valid ISO-8601 timestamp string.
 */
export function toIsoTimestamp(isoOrDate) {
  const date = isoOrDate ? new Date(isoOrDate) : new Date();
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}
