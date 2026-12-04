export const ROLL_REGEX = /\b\d{4}[A-Z]{2,5}\d{3,4}\b/i;
export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const DEFAULT_DEPARTMENT = 'CSBS';

export const FIELD_LIMITS = Object.freeze({
  ROLL_NUMBER_MAX: 20,
  NAME_MAX: 120,
  DEPARTMENT_MAX: 30,
  METHOD_MAX: 30
});

export const ATTENDANCE_STATUS = Object.freeze({
  PRESENT: 'Present',
  ABSENT: 'Absent'
});

export const ATTENDANCE_METHOD = Object.freeze({
  BARCODE: 'barcode',
  MANUAL_TOGGLE: 'manual-toggle',
  OFFLINE_SYNC: 'offline-sync'
});

export const SCAN_RESULT_STATUS = Object.freeze({
  MARKED: 'marked',
  ALREADY_MARKED: 'already_marked',
  UNKNOWN: 'unknown'
});
