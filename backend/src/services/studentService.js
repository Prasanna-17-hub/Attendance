import { DEFAULT_DEPARTMENT, FIELD_LIMITS } from '../constants/attendance.js';
import { ValidationError } from '../errors/AppError.js';
import { studentRepository as defaultStudentRepository } from '../repositories/studentRepository.js';
import { logger } from '../utils/logger.js';
import { normalizeRollNumber, requireValidRollNumber } from '../utils/rollNumber.js';

function normalizeStudentInput(raw, { strict = false } = {}) {
  const rawRoll =
    typeof raw?.rollNumber === 'string'
      ? raw.rollNumber
      : typeof raw?.rollNumber === 'number'
        ? String(raw.rollNumber)
        : '';
  const rollNumber = normalizeRollNumber(rawRoll);
  const name = typeof raw?.name === 'string' ? raw.name.trim() : String(raw?.name ?? '').trim();
  const departmentInput =
    typeof raw?.department === 'string' ? raw.department : String(raw?.department ?? '');
  const department = departmentInput.trim().toUpperCase() || DEFAULT_DEPARTMENT;

  if (!rollNumber || !name) {
    if (strict) {
      throw new ValidationError('rollNumber and name are required');
    }
    return null;
  }

  if (name.length > FIELD_LIMITS.NAME_MAX) {
    throw new ValidationError(`name must be at most ${FIELD_LIMITS.NAME_MAX} characters`);
  }

  if (department.length > FIELD_LIMITS.DEPARTMENT_MAX) {
    throw new ValidationError(`department must be at most ${FIELD_LIMITS.DEPARTMENT_MAX} characters`);
  }

  return { rollNumber, name, department };
}

/**
 * Business logic for student roster management.
 */
export function createStudentService(studentRepo = defaultStudentRepository) {
  return {
    async listStudents(departmentQuery) {
      const department =
        typeof departmentQuery === 'string' && departmentQuery.trim()
          ? departmentQuery.trim().toUpperCase()
          : undefined;

      const students = await studentRepo.findAll({ department });
      return { students };
    },

    async upsertStudent(payload) {
      const normalized = normalizeStudentInput(payload, { strict: true });
      const student = await studentRepo.upsert(normalized);
      return { student };
    },

    async bulkImportStudents(studentsInput) {
      const students = Array.isArray(studentsInput) ? studentsInput : [];
      if (students.length === 0) {
        throw new ValidationError('students array is required');
      }

      const validRows = [];
      for (const row of students) {
        const normalized = normalizeStudentInput(row, { strict: false });
        if (normalized) {
          validRows.push(normalized);
        }
      }

      if (validRows.length === 0) {
        throw new ValidationError('No valid student rows provided');
      }

      const imported = await studentRepo.bulkUpsert(validRows);
      return { imported };
    },

    async clearAllStudents() {
      logger.warn('Clearing all student and attendance records');
      await studentRepo.deleteAll();
      return { cleared: true };
    },

    async deleteStudent(rollNumberInput) {
      const rollNumber = requireValidRollNumber(rollNumberInput, 'Valid rollNumber is required');
      await studentRepo.deleteByRollNumber(rollNumber);
      return { deleted: rollNumber };
    }
  };
}

export const studentService = createStudentService();
