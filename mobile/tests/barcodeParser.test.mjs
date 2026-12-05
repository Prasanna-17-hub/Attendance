import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractRollNumber,
  getLocalDateString,
  shiftDateString
} from '../src/utils/barcodeParser.js';

test('extractRollNumber handles Panimalar CSBS roll numbers and URLs', () => {
  assert.equal(extractRollNumber('2023PECCB246'), '2023PECCB246');
  assert.equal(extractRollNumber('2023pecb246'), '2023PECB246');
  assert.equal(extractRollNumber('https://panimalar.ac.in/id/2023PECCB246'), '2023PECCB246');
  assert.equal(extractRollNumber('https://panimalar.ac.in/verify?roll=2023peccb246'), '2023PECCB246');
  assert.equal(extractRollNumber('INVALID'), null);
});

test('getLocalDateString and shiftDateString format dates in YYYY-MM-DD', () => {
  const sample = new Date(2026, 10, 30, 15, 30, 0);
  assert.equal(getLocalDateString(sample), '2026-11-30');
  assert.equal(shiftDateString('2026-11-30', 1), '2026-12-01');
  assert.equal(shiftDateString('2026-11-30', -1), '2026-11-29');
});
