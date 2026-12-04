import { FIELD_LIMITS, ROLL_REGEX } from '../constants/attendance.js';
import { ValidationError } from '../errors/AppError.js';

/**
 * Extracts and uppercases a roll number from raw text or URL-encoded scanner payloads.
 */
export function normalizeRollNumber(input) {
  if (typeof input !== 'string') {
    return null;
  }

  let candidate = input.trim();
  if (!candidate) {
    return null;
  }

  try {
    candidate = decodeURIComponent(candidate);
  } catch {
    // Keep raw string when payload contains malformed percent-encoding
  }

  const match = candidate.match(ROLL_REGEX);
  const normalized = (match ? match[0] : candidate).trim().toUpperCase();
  if (!normalized || normalized.length > FIELD_LIMITS.ROLL_NUMBER_MAX) {
    return null;
  }

  return normalized;
}

/**
 * Normalizes a roll number and throws ValidationError when missing or malformed.
 */
export function requireValidRollNumber(input, errorMessage = 'Valid rollNumber is required') {
  const normalized = normalizeRollNumber(input);
  if (!normalized) {
    throw new ValidationError(errorMessage);
  }
  return normalized;
}
