import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NotFoundError, ValidationError } from '../../src/errors/AppError.js';
import { createAttendanceRepository } from '../../src/repositories/attendanceRepository.js';
import { createStudentRepository } from '../../src/repositories/studentRepository.js';
import { createAttendanceService } from '../../src/services/attendanceService.js';
import { createStudentService } from '../../src/services/studentService.js';

describe('studentService', () => {
  it('upserts student with normalized rollNumber and default department', async () => {
    let saved = null;
    const service = createStudentService({
      async upsert(student) {
        saved = student;
        return student;
      }
    });

    const result = await service.upsertStudent({
      rollNumber: ' 2023csbs005 ',
      name: '  Aarav  '
    });

    assert.deepEqual(saved, {
      rollNumber: '2023CSBS005',
      name: 'Aarav',
      department: 'CSBS'
    });
    assert.deepEqual(result, { student: saved });
  });

  it('throws ValidationError when rollNumber or name is missing', async () => {
    const service = createStudentService({});
    await assert.rejects(
      () => service.upsertStudent({ rollNumber: '', name: 'Aarav' }),
      ValidationError
    );
    await assert.rejects(
      () => service.upsertStudent({ rollNumber: '2023CSBS001', name: '   ' }),
      ValidationError
    );
  });

  it('filters invalid rows in bulkImportStudents and rejects empty valid sets', async () => {
    let batch = [];
    const service = createStudentService({
      async bulkUpsert(rows) {
        batch = rows;
        return rows.length;
      }
    });

    const result = await service.bulkImportStudents([
      { rollNumber: '2023csbs001', name: 'One', department: 'csbs' },
      { rollNumber: '', name: 'Missing Roll' },
      { rollNumber: '2023csbs002', name: 'Two' }
    ]);

    assert.deepEqual(result, { imported: 2 });
    assert.deepEqual(batch, [
      { rollNumber: '2023CSBS001', name: 'One', department: 'CSBS' },
      { rollNumber: '2023CSBS002', name: 'Two', department: 'CSBS' }
    ]);

    await assert.rejects(
      () => service.bulkImportStudents([{ rollNumber: '', name: '' }]),
      ValidationError
    );
  });
});

describe('attendanceService', () => {
  it('marks present on first scan and returns already_marked on repeat scan', async () => {
    const stored = new Map();
    const student = { rollNumber: '2023CSBS001', name: 'Aarav', department: 'CSBS' };

    const service = createAttendanceService({
      studentRepo: {
        async findByRollNumber(roll) {
          return roll === student.rollNumber ? student : null;
        }
      },
      attendanceRepo: {
        async findOneByDateAndRoll(date, roll) {
          return stored.get(`${date}::${roll}`) || null;
        },
        async upsertRecord(record) {
          stored.set(`${record.date}::${record.rollNumber}`, {
            id: 1,
            status: record.status,
            timestamp: record.checkedInAt,
            method: record.method
          });
        }
      }
    });

    const first = await service.scanAttendance({
      rollNumber: '2023csbs001',
      date: '2026-12-04',
      timestamp: '2026-12-04T09:00:00.000Z'
    });
    assert.equal(first.statusCode, 201);
    assert.equal(first.body.status, 'marked');

    const second = await service.scanAttendance({
      rollNumber: '2023csbs001',
      date: '2026-12-04'
    });
    assert.equal(second.statusCode, 200);
    assert.equal(second.body.status, 'already_marked');
  });

  it('throws NotFoundError with unknown scan payload for unregistered rollNumber', async () => {
    const service = createAttendanceService({
      studentRepo: {
        async findByRollNumber() {
          return null;
        }
      },
      attendanceRepo: {}
    });

    await assert.rejects(
      () => service.scanAttendance({ rollNumber: '2023CSBS999', date: '2026-12-04' }),
      (err) => {
        assert.equal(err instanceof NotFoundError, true);
        assert.deepEqual(err.payload, { status: 'unknown', rollNumber: '2023CSBS999' });
        return true;
      }
    );
  });

  it('skips invalid rows and syncs valid records in syncAttendance', async () => {
    let syncedPayload = [];
    const service = createAttendanceService({
      studentRepo: {},
      attendanceRepo: {
        async syncBatch(records) {
          syncedPayload = records;
          return records.length;
        }
      }
    });

    const result = await service.syncAttendance([
      { rollNumber: '2023csbs001', date: '2026-12-04', status: 'Present' },
      { rollNumber: '2023csbs002', date: '2026-02-30', status: 'Present' },
      { rollNumber: '2023csbs003', date: '2026-12-04', status: 'Absent' }
    ]);

    assert.deepEqual(result, { synced: 2 });
    assert.equal(syncedPayload.length, 2);
    assert.equal(syncedPayload[1].checkedInAt, null);
    assert.equal(syncedPayload[0].method, 'offline-sync');
  });
});

describe('repositories transaction batching', () => {
  it('studentRepository.bulkUpsert deduplicates roll numbers inside transaction', async () => {
    const calls = [];
    const repo = createStudentRepository({
      async withTransaction(fn) {
        return fn({
          async query(sql, params) {
            calls.push({ sql, params });
          }
        });
      }
    });

    const count = await repo.bulkUpsert([
      { rollNumber: '2023CSBS001', name: 'Old Name', department: 'CSBS' },
      { rollNumber: '2023CSBS001', name: 'New Name', department: 'CSBS' },
      { rollNumber: '2023CSBS002', name: 'Second', department: 'IT' }
    ]);

    assert.equal(count, 3);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].params[0], ['2023CSBS001', '2023CSBS002']);
    assert.deepEqual(calls[0].params[1], ['New Name', 'Second']);
  });

  it('attendanceRepository.syncBatch deduplicates (date, rollNumber) inside transaction', async () => {
    const calls = [];
    const repo = createAttendanceRepository({
      async withTransaction(fn) {
        return fn({
          async query(sql, params) {
            calls.push({ sql, params });
          }
        });
      }
    });

    const count = await repo.syncBatch([
      {
        date: '2026-12-04',
        rollNumber: '2023CSBS001',
        status: 'Present',
        checkedInAt: '2026-12-04T09:00:00.000Z',
        method: 'offline-sync'
      },
      {
        date: '2026-12-04',
        rollNumber: '2023CSBS001',
        status: 'Absent',
        checkedInAt: null,
        method: 'offline-sync'
      }
    ]);

    assert.equal(count, 2);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].params[0], ['2026-12-04']);
    assert.deepEqual(calls[0].params[1], ['2023CSBS001']);
    assert.deepEqual(calls[0].params[2], ['Absent']);
  });
});
