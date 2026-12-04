import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ValidationError } from '../../src/errors/AppError.js';
import {
  isValidDateString,
  requireValidDateString,
  toIsoTimestamp
} from '../../src/utils/dateTime.js';
import { normalizeRollNumber, requireValidRollNumber } from '../../src/utils/rollNumber.js';

describe('rollNumber utilities', () => {
  it('normalizes plain and lowercase roll numbers', () => {
    assert.equal(normalizeRollNumber(' 2023csbs001 '), '2023CSBS001');
  });

  it('extracts roll numbers from URL-encoded barcode payloads', () => {
    const encoded = encodeURIComponent('https://college.edu/id?roll=2023csbs014');
    assert.equal(normalizeRollNumber(encoded), '2023CSBS014');
  });

  it('keeps fallback uppercase code when regex does not match within length limit', () => {
    assert.equal(normalizeRollNumber('csbs-01'), 'CSBS-01');
  });

  it('returns null for non-strings, empty strings, or oversized roll numbers', () => {
    assert.equal(normalizeRollNumber(null), null);
    assert.equal(normalizeRollNumber(12345), null);
    assert.equal(normalizeRollNumber('   '), null);
    assert.equal(normalizeRollNumber('X'.repeat(21)), null);
  });

  it('requireValidRollNumber throws ValidationError on invalid input', () => {
    assert.throws(() => requireValidRollNumber(''), ValidationError);
    assert.equal(requireValidRollNumber('2023csbs002'), '2023CSBS002');
  });
});

describe('dateTime utilities', () => {
  it('validates real calendar YYYY-MM-DD dates', () => {
    assert.equal(isValidDateString('2026-12-04'), true);
    assert.equal(isValidDateString('2024-02-29'), true);
    assert.equal(isValidDateString('2025-02-29'), false);
    assert.equal(isValidDateString('2026-02-30'), false);
    assert.equal(isValidDateString('2026-13-01'), false);
    assert.equal(isValidDateString('04-12-2026'), false);
    assert.equal(isValidDateString(null), false);
  });

  it('requireValidDateString trims valid dates and rejects invalid ones', () => {
    assert.equal(requireValidDateString(' 2026-12-04 '), '2026-12-04');
    assert.throws(() => requireValidDateString('2026-02-30'), ValidationError);
  });

  it('toIsoTimestamp normalizes valid timestamps and falls back for invalid values', () => {
    assert.equal(toIsoTimestamp('2026-12-04T10:00:00.000Z'), '2026-12-04T10:00:00.000Z');
    const fallback = toIsoTimestamp('not-a-date');
    assert.equal(Number.isNaN(Date.parse(fallback)), false);
  });
});
