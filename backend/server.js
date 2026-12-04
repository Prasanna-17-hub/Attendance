import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { pool, activeDatabaseName, testDatabaseConnection, initializeDatabase } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();
const PORT = Number(process.env.PORT || 5000);
const ROLL_REGEX = /\b\d{4}[A-Z]{2,5}\d{3,4}\b/i;

function normalizeRollNumber(input) {
  if (typeof input !== 'string') return null;
  let candidate = input.trim();
  if (!candidate) return null;
  try {
    candidate = decodeURIComponent(candidate);
  } catch {
    // keep raw string
  }
  const match = candidate.match(ROLL_REGEX);
  return match ? match[0].toUpperCase() : candidate.toUpperCase();
}

function toIsoTimestamp(isoOrDate) {
  const d = isoOrDate ? new Date(isoOrDate) : new Date();
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*'
  })
);
app.use(express.json({ limit: '2mb' }));

// Health check
app.get('/api/health', async (_req, res) => {
  try {
    await testDatabaseConnection();
    res.json({
      ok: true,
      engine: 'postgresql',
      database: activeDatabaseName
    });
  } catch (err) {
    res.status(500).json({ ok: false, engine: 'postgresql', error: err.message });
  }
});

// GET /api/students?department=CSBS
app.get('/api/students', async (req, res) => {
  try {
    const department = req.query.department;
    const sql = department
      ? `SELECT roll_number AS "rollNumber", name, department, created_at AS "createdAt"
         FROM students
         WHERE department = $1
         ORDER BY roll_number ASC`
      : `SELECT roll_number AS "rollNumber", name, department, created_at AS "createdAt"
         FROM students
         ORDER BY roll_number ASC`;
    const params = department ? [String(department).toUpperCase()] : [];
    const { rows } = await pool.query(sql, params);
    res.json({ students: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/students
app.post('/api/students', async (req, res) => {
  try {
    const rollNumber = normalizeRollNumber(req.body?.rollNumber);
    const name = String(req.body?.name || '').trim();
    const department = String(req.body?.department || 'CSBS').trim().toUpperCase();

    if (!rollNumber || !name) {
      return res.status(400).json({ error: 'rollNumber and name are required' });
    }

    await pool.query(
      `INSERT INTO students (roll_number, name, department)
       VALUES ($1, $2, $3)
       ON CONFLICT (roll_number)
       DO UPDATE SET name = EXCLUDED.name, department = EXCLUDED.department, updated_at = NOW()`,
      [rollNumber, name, department]
    );

    res.status(201).json({ student: { rollNumber, name, department } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/students/bulk
app.post('/api/students/bulk', async (req, res) => {
  const students = Array.isArray(req.body?.students) ? req.body.students : [];
  if (students.length === 0) {
    return res.status(400).json({ error: 'students array is required' });
  }

  const validRows = [];
  for (const row of students) {
    const rollNumber = normalizeRollNumber(String(row.rollNumber || ''));
    const name = String(row.name || '').trim();
    const department = String(row.department || 'CSBS').trim().toUpperCase();
    if (rollNumber && name) {
      validRows.push({ rollNumber, name, department: department || 'CSBS' });
    }
  }

  if (validRows.length === 0) {
    return res.status(400).json({ error: 'No valid student rows provided' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const s of validRows) {
      await client.query(
        `INSERT INTO students (roll_number, name, department)
         VALUES ($1, $2, $3)
         ON CONFLICT (roll_number)
         DO UPDATE SET name = EXCLUDED.name, department = EXCLUDED.department, updated_at = NOW()`,
        [s.rollNumber, s.name, s.department]
      );
    }
    await client.query('COMMIT');
    res.json({ imported: validRows.length });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// DELETE /api/students (clear all students)
app.delete('/api/students', async (_req, res) => {
  try {
    await pool.query('TRUNCATE TABLE attendance, students RESTART IDENTITY');
    res.json({ cleared: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/students/:rollNumber
app.delete('/api/students/:rollNumber', async (req, res) => {
  try {
    const rollNumber = normalizeRollNumber(req.params.rollNumber);
    await pool.query('DELETE FROM students WHERE roll_number = $1', [rollNumber]);
    res.json({ deleted: rollNumber });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/attendance?date=YYYY-MM-DD
app.get('/api/attendance', async (req, res) => {
  try {
    const date = String(req.query.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Valid date (YYYY-MM-DD) is required' });
    }

    const { rows } = await pool.query(
      `SELECT
         a.id,
         a.attendance_date::text AS date,
         a.roll_number AS "rollNumber",
         s.name,
         s.department,
         a.status,
         a.checked_in_at AS timestamp,
         a.method
       FROM attendance a
       INNER JOIN students s ON s.roll_number = a.roll_number
       WHERE a.attendance_date = $1::date
       ORDER BY a.roll_number ASC`,
      [date]
    );

    res.json({ date, records: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/attendance/scan
app.post('/api/attendance/scan', async (req, res) => {
  try {
    const rollNumber = normalizeRollNumber(req.body?.rollNumber);
    const date = String(req.body?.date || '').trim();
    const method = String(req.body?.method || 'barcode').trim();
    const checkedInAt = toIsoTimestamp(req.body?.timestamp);

    if (!rollNumber || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Valid rollNumber and date (YYYY-MM-DD) are required' });
    }

    const { rows: studentRows } = await pool.query(
      'SELECT roll_number AS "rollNumber", name, department FROM students WHERE roll_number = $1',
      [rollNumber]
    );

    if (studentRows.length === 0) {
      return res.status(404).json({ status: 'unknown', rollNumber });
    }

    const { rows: existingRows } = await pool.query(
      `SELECT id, status, checked_in_at AS timestamp, method
       FROM attendance
       WHERE attendance_date = $1::date AND roll_number = $2`,
      [date, rollNumber]
    );

    if (existingRows.length > 0 && existingRows[0].status === 'Present') {
      return res.json({
        status: 'already_marked',
        student: studentRows[0],
        record: existingRows[0]
      });
    }

    await pool.query(
      `INSERT INTO attendance (attendance_date, roll_number, status, checked_in_at, method)
       VALUES ($1::date, $2, 'Present', $3::timestamptz, $4)
       ON CONFLICT (attendance_date, roll_number)
       DO UPDATE SET status = 'Present', checked_in_at = EXCLUDED.checked_in_at, method = EXCLUDED.method, updated_at = NOW()`,
      [date, rollNumber, checkedInAt, method]
    );

    res.status(201).json({
      status: 'marked',
      student: studentRows[0],
      record: { date, rollNumber, status: 'Present', timestamp: checkedInAt, method }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/attendance
app.patch('/api/attendance', async (req, res) => {
  try {
    const rollNumber = normalizeRollNumber(req.body?.rollNumber);
    const date = String(req.body?.date || '').trim();
    const status = req.body?.status === 'Absent' ? 'Absent' : 'Present';

    if (!rollNumber || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Valid rollNumber and date (YYYY-MM-DD) are required' });
    }

    const checkedInAt = status === 'Present' ? new Date().toISOString() : null;

    await pool.query(
      `INSERT INTO attendance (attendance_date, roll_number, status, checked_in_at, method)
       VALUES ($1::date, $2, $3, $4::timestamptz, 'manual-toggle')
       ON CONFLICT (attendance_date, roll_number)
       DO UPDATE SET status = EXCLUDED.status, checked_in_at = EXCLUDED.checked_in_at, method = 'manual-toggle', updated_at = NOW()`,
      [date, rollNumber, status, checkedInAt]
    );

    res.json({ date, rollNumber, status, timestamp: checkedInAt });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/attendance/sync
app.post('/api/attendance/sync', async (req, res) => {
  const records = Array.isArray(req.body?.records) ? req.body.records : [];
  if (records.length === 0) {
    return res.json({ synced: 0 });
  }

  let synced = 0;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const rec of records) {
      const rollNumber = normalizeRollNumber(rec.rollNumber);
      const date = String(rec.date || '').trim();
      const status = rec.status === 'Absent' ? 'Absent' : 'Present';
      const checkedInAt = status === 'Present' ? toIsoTimestamp(rec.timestamp) : null;
      const method = String(rec.method || 'offline-sync');

      if (!rollNumber || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;

      await client.query(
        `INSERT INTO attendance (attendance_date, roll_number, status, checked_in_at, method)
         VALUES ($1::date, $2, $3, $4::timestamptz, $5)
         ON CONFLICT (attendance_date, roll_number)
         DO UPDATE SET status = EXCLUDED.status, checked_in_at = EXCLUDED.checked_in_at, method = EXCLUDED.method, updated_at = NOW()`,
        [date, rollNumber, status, checkedInAt, method]
      );
      synced += 1;
    }
    await client.query('COMMIT');
    res.json({ synced });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

async function startServer() {
  try {
    await initializeDatabase();
  } catch (err) {
    console.warn('Warning: PostgreSQL auto-init skipped/failed:', err.message);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Attendance PostgreSQL API listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
