import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, beforeEach, describe, it } from 'node:test';

process.env.LOG_LEVEL = 'silent';

const { createApp } = await import('../../src/app.js');
const { createHealthService } = await import('../../src/services/healthService.js');
const { createStudentService } = await import('../../src/services/studentService.js');
const { createAttendanceService } = await import('../../src/services/attendanceService.js');

function createInMemoryState() {
  const students = new Map();
  const attendance = new Map();
  let healthy = true;
  let nextId = 1;

  const studentRepo = {
    async findAll({ department } = {}) {
      return Array.from(students.values())
        .filter((s) => !department || s.department === department)
        .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));
    },
    async findByRollNumber(rollNumber) {
      return students.get(rollNumber) || null;
    },
    async upsert({ rollNumber, name, department }) {
      const record = {
        rollNumber,
        name,
        department,
        createdAt: new Date().toISOString()
      };
      students.set(rollNumber, record);
      return { rollNumber, name, department };
    },
    async bulkUpsert(rows) {
      for (const row of rows) {
        await this.upsert(row);
      }
      return rows.length;
    },
    async deleteAll() {
      students.clear();
      attendance.clear();
      nextId = 1;
    },
    async deleteByRollNumber(rollNumber) {
      students.delete(rollNumber);
      for (const key of attendance.keys()) {
        if (key.endsWith(`::${rollNumber}`)) {
          attendance.delete(key);
        }
      }
    }
  };

  const attendanceRepo = {
    async findByDate(date) {
      const results = [];
      for (const rec of attendance.values()) {
        if (rec.date !== date) continue;
        const student = students.get(rec.rollNumber);
        if (!student) continue;
        results.push({
          id: rec.id,
          date: rec.date,
          rollNumber: rec.rollNumber,
          name: student.name,
          department: student.department,
          status: rec.status,
          timestamp: rec.checkedInAt,
          method: rec.method
        });
      }
      return results.sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));
    },
    async findOneByDateAndRoll(date, rollNumber) {
      const rec = attendance.get(`${date}::${rollNumber}`);
      if (!rec) return null;
      return {
        id: rec.id,
        status: rec.status,
        timestamp: rec.checkedInAt,
        method: rec.method
      };
    },
    async upsertRecord({ date, rollNumber, status, checkedInAt, method }) {
      if (!students.has(rollNumber)) {
        const fkErr = new Error('foreign key violation');
        fkErr.code = '23503';
        throw fkErr;
      }
      const key = `${date}::${rollNumber}`;
      const existing = attendance.get(key);
      attendance.set(key, {
        id: existing?.id || nextId++,
        date,
        rollNumber,
        status,
        checkedInAt,
        method
      });
    },
    async syncBatch(records) {
      for (const rec of records) {
        await this.upsertRecord(rec);
      }
      return records.length;
    }
  };

  const dbMock = {
    async testDatabaseConnection() {
      if (!healthy) {
        throw new Error('Connection refused');
      }
      return true;
    },
    getActiveDatabaseName() {
      return 'Smart_attendance';
    }
  };

  return {
    setHealthy(value) {
      healthy = value;
    },
    reset() {
      healthy = true;
      students.clear();
      attendance.clear();
      nextId = 1;
    },
    services: {
      healthService: createHealthService(dbMock),
      studentService: createStudentService(studentRepo),
      attendanceService: createAttendanceService({
        attendanceRepo,
        studentRepo,
        n8nConfig: { webhookUrl: null, webhookMethod: 'GET', timeoutMs: 5000 },
        fetchImpl: async (url, init) => {
          assert.equal(init.method, 'GET');
          assert.equal(init.body, undefined);
          assert.match(url, /date=2026-12-04/);
          return {
            ok: true,
            status: 200,
            async text() {
              return JSON.stringify({ message: 'Email delivered' });
            }
          };
        }
      })
    }
  };
}

describe('Backend HTTP API integration', () => {
  const state = createInMemoryState();
  let server;
  let baseUrl;

  before(async () => {
    const app = createApp({ services: state.services });
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  beforeEach(() => {
    state.reset();
  });

  after(async () => {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  });

  async function request(path, options = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      headers: { 'content-type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const body = await response.json();
    return { status: response.status, headers: response.headers, body };
  }

  it('sets defensive headers and serves /api/health', async () => {
    const res = await request('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(res.body, {
      ok: true,
      engine: 'postgresql',
      database: 'Smart_attendance'
    });

    state.setHealthy(false);
    const unhealthy = await request('/api/health');
    assert.equal(unhealthy.status, 500);
    assert.deepEqual(unhealthy.body, {
      ok: false,
      engine: 'postgresql',
      error: 'Connection refused'
    });
  });

  it('supports student CRUD and bulk import', async () => {
    const createRes = await request('/api/students', {
      method: 'POST',
      body: JSON.stringify({ rollNumber: '2023csbs001', name: 'Aarav' })
    });
    assert.equal(createRes.status, 201);
    assert.deepEqual(createRes.body, {
      student: { rollNumber: '2023CSBS001', name: 'Aarav', department: 'CSBS' }
    });

    const bulkRes = await request('/api/students/bulk', {
      method: 'POST',
      body: JSON.stringify({
        students: [
          { rollNumber: '2023csbs002', name: 'Diya', department: 'csbs' },
          { rollNumber: '2023it001', name: 'Kiran', department: 'it' },
          { rollNumber: '', name: 'Invalid' }
        ]
      })
    });
    assert.equal(bulkRes.status, 200);
    assert.deepEqual(bulkRes.body, { imported: 2 });

    const filteredRes = await request('/api/students?department=csbs');
    assert.equal(filteredRes.status, 200);
    assert.equal(filteredRes.body.students.length, 2);

    const deleteOne = await request('/api/students/2023csbs002', { method: 'DELETE' });
    assert.equal(deleteOne.status, 200);
    assert.deepEqual(deleteOne.body, { deleted: '2023CSBS002' });

    const clearRes = await request('/api/students', { method: 'DELETE' });
    assert.equal(clearRes.status, 200);
    assert.deepEqual(clearRes.body, { cleared: true });
  });

  it('handles attendance scan, repeat scan, manual toggle, query, and offline sync', async () => {
    await request('/api/students', {
      method: 'POST',
      body: JSON.stringify({ rollNumber: '2023CSBS010', name: 'Meera' })
    });

    const unknownScan = await request('/api/attendance/scan', {
      method: 'POST',
      body: JSON.stringify({ rollNumber: '2023CSBS999', date: '2026-12-04' })
    });
    assert.equal(unknownScan.status, 404);
    assert.deepEqual(unknownScan.body, { status: 'unknown', rollNumber: '2023CSBS999' });

    const firstScan = await request('/api/attendance/scan', {
      method: 'POST',
      body: JSON.stringify({
        rollNumber: '2023csbs010',
        date: '2026-12-04',
        timestamp: '2026-12-04T08:30:00.000Z'
      })
    });
    assert.equal(firstScan.status, 201);
    assert.equal(firstScan.body.status, 'marked');

    const repeatScan = await request('/api/attendance/scan', {
      method: 'POST',
      body: JSON.stringify({ rollNumber: '2023CSBS010', date: '2026-12-04' })
    });
    assert.equal(repeatScan.status, 200);
    assert.equal(repeatScan.body.status, 'already_marked');

    const toggleAbsent = await request('/api/attendance', {
      method: 'PATCH',
      body: JSON.stringify({ rollNumber: '2023CSBS010', date: '2026-12-04', status: 'Absent' })
    });
    assert.equal(toggleAbsent.status, 200);
    assert.equal(toggleAbsent.body.status, 'Absent');
    assert.equal(toggleAbsent.body.timestamp, null);

    const listRes = await request('/api/attendance?date=2026-12-04');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.records.length, 1);
    assert.equal(listRes.body.records[0].status, 'Absent');

    const syncRes = await request('/api/attendance/sync', {
      method: 'POST',
      body: JSON.stringify({
        records: [
          { rollNumber: '2023CSBS010', date: '2026-12-04', status: 'Present' },
          { rollNumber: '2023CSBS010', date: '2026-02-30', status: 'Present' }
        ]
      })
    });
    assert.equal(syncRes.status, 200);
    assert.deepEqual(syncRes.body, { synced: 1 });
  });

  it('returns clean 400 and 404 responses for invalid payloads and unknown routes', async () => {
    const badJson = await fetch(`${baseUrl}/api/students`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"broken": '
    });
    assert.equal(badJson.status, 400);
    assert.deepEqual(await badJson.json(), { error: 'Invalid JSON payload' });

    const badDate = await request('/api/attendance?date=2026-02-30');
    assert.equal(badDate.status, 400);

    const notFound = await request('/api/nonexistent');
    assert.equal(notFound.status, 404);

    const fkError = await request('/api/attendance/sync', {
      method: 'POST',
      body: JSON.stringify({
        records: [{ rollNumber: '2023CSBS404', date: '2026-12-04', status: 'Present' }]
      })
    });
    assert.equal(fkError.status, 404);
    assert.deepEqual(fkError.body, { error: 'Referenced student record was not found' });

    const missingWebhook = await request('/api/attendance/send-hod', {
      method: 'POST',
      body: JSON.stringify({ date: '2026-12-04' })
    });
    assert.equal(missingWebhook.status, 400);

    const sentHod = await request('/api/attendance/send-hod', {
      method: 'POST',
      body: JSON.stringify({
        date: '2026-12-04',
        webhookUrl: 'https://n8n.example.com/webhook/test//'
      })
    });
    assert.equal(sentHod.status, 200);
    assert.equal(sentHod.body.sent, true);
    assert.deepEqual(sentHod.body.n8nResponse, { message: 'Email delivered' });
  });
});
