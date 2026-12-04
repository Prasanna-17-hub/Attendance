import {
  ATTENDANCE_METHOD,
  ATTENDANCE_STATUS,
  FIELD_LIMITS,
  SCAN_RESULT_STATUS
} from '../constants/attendance.js';
import { NotFoundError, ValidationError } from '../errors/AppError.js';
import { attendanceRepository as defaultAttendanceRepository } from '../repositories/attendanceRepository.js';
import { studentRepository as defaultStudentRepository } from '../repositories/studentRepository.js';
import { isValidDateString, requireValidDateString, toIsoTimestamp } from '../utils/dateTime.js';
import { normalizeRollNumber } from '../utils/rollNumber.js';

function normalizeMethod(rawMethod, fallback) {
  const method = typeof rawMethod === 'string' ? rawMethod.trim() : '';
  const resolved = method || fallback;
  if (resolved.length > FIELD_LIMITS.METHOD_MAX) {
    throw new ValidationError(`method must be at most ${FIELD_LIMITS.METHOD_MAX} characters`);
  }
  return resolved;
}

function normalizeStatus(rawStatus) {
  return rawStatus === ATTENDANCE_STATUS.ABSENT
    ? ATTENDANCE_STATUS.ABSENT
    : ATTENDANCE_STATUS.PRESENT;
}

/**
 * Business logic for attendance querying, scanning, toggling, and offline sync.
 */
export function createAttendanceService({
  attendanceRepo = defaultAttendanceRepository,
  studentRepo = defaultStudentRepository
} = {}) {
  return {
    async getAttendanceByDate(dateInput) {
      const date = requireValidDateString(dateInput);
      const records = await attendanceRepo.findByDate(date);
      return { date, records };
    },

    async scanAttendance(payload) {
      const rollNumber = normalizeRollNumber(payload?.rollNumber);
      const date = typeof payload?.date === 'string' ? payload.date.trim() : '';
      if (!rollNumber || !isValidDateString(date)) {
        throw new ValidationError('Valid rollNumber and date (YYYY-MM-DD) are required');
      }

      const method = normalizeMethod(payload?.method, ATTENDANCE_METHOD.BARCODE);
      const checkedInAt = toIsoTimestamp(payload?.timestamp);

      const student = await studentRepo.findByRollNumber(rollNumber);
      if (!student) {
        throw new NotFoundError(`Student ${rollNumber} not found`, {
          payload: { status: SCAN_RESULT_STATUS.UNKNOWN, rollNumber }
        });
      }

      const existing = await attendanceRepo.findOneByDateAndRoll(date, rollNumber);
      if (existing && existing.status === ATTENDANCE_STATUS.PRESENT) {
        return {
          statusCode: 200,
          body: {
            status: SCAN_RESULT_STATUS.ALREADY_MARKED,
            student,
            record: existing
          }
        };
      }

      await attendanceRepo.upsertRecord({
        date,
        rollNumber,
        status: ATTENDANCE_STATUS.PRESENT,
        checkedInAt,
        method
      });

      return {
        statusCode: 201,
        body: {
          status: SCAN_RESULT_STATUS.MARKED,
          student,
          record: {
            date,
            rollNumber,
            status: ATTENDANCE_STATUS.PRESENT,
            timestamp: checkedInAt,
            method
          }
        }
      };
    },

    async toggleAttendance(payload) {
      const rollNumber = normalizeRollNumber(payload?.rollNumber);
      const date = typeof payload?.date === 'string' ? payload.date.trim() : '';
      if (!rollNumber || !isValidDateString(date)) {
        throw new ValidationError('Valid rollNumber and date (YYYY-MM-DD) are required');
      }

      const student = await studentRepo.findByRollNumber(rollNumber);
      if (!student) {
        throw new NotFoundError(`Student ${rollNumber} not found`, {
          payload: { error: `Student ${rollNumber} not found`, status: SCAN_RESULT_STATUS.UNKNOWN, rollNumber }
        });
      }

      const status = normalizeStatus(payload?.status);
      const checkedInAt = status === ATTENDANCE_STATUS.PRESENT ? new Date().toISOString() : null;

      await attendanceRepo.upsertRecord({
        date,
        rollNumber,
        status,
        checkedInAt,
        method: ATTENDANCE_METHOD.MANUAL_TOGGLE
      });

      return { date, rollNumber, status, timestamp: checkedInAt };
    },

    async syncAttendance(recordsInput) {
      const records = Array.isArray(recordsInput) ? recordsInput : [];
      if (records.length === 0) {
        return { synced: 0 };
      }

      const validRecords = [];
      for (const rec of records) {
        const rollNumber = normalizeRollNumber(rec?.rollNumber);
        const date = typeof rec?.date === 'string' ? rec.date.trim() : '';
        if (!rollNumber || !isValidDateString(date)) {
          continue;
        }

        const status = normalizeStatus(rec?.status);
        const checkedInAt =
          status === ATTENDANCE_STATUS.PRESENT ? toIsoTimestamp(rec?.timestamp) : null;
        const method = normalizeMethod(rec?.method, ATTENDANCE_METHOD.OFFLINE_SYNC);

        validRecords.push({ date, rollNumber, status, checkedInAt, method });
      }

      if (validRecords.length === 0) {
        return { synced: 0 };
      }

      const synced = await attendanceRepo.syncBatch(validRecords);
      return { synced };
    }
  };
}

export const attendanceService = createAttendanceService();
