import * as defaultDb from '../config/database.js';

const ATTENDANCE_CONFLICT_CLAUSE = `
  ON CONFLICT (attendance_date, roll_number)
  DO UPDATE SET
    status = EXCLUDED.status,
    checked_in_at = EXCLUDED.checked_in_at,
    method = EXCLUDED.method,
    updated_at = NOW()
`;

const UPSERT_ATTENDANCE_SQL = `
  INSERT INTO attendance (attendance_date, roll_number, status, checked_in_at, method)
  VALUES ($1::date, $2, $3, $4::timestamptz, $5)
  ${ATTENDANCE_CONFLICT_CLAUSE}
`;

const BULK_UPSERT_ATTENDANCE_SQL = `
  INSERT INTO attendance (attendance_date, roll_number, status, checked_in_at, method)
  SELECT * FROM UNNEST($1::date[], $2::varchar[], $3::varchar[], $4::timestamptz[], $5::varchar[])
  ${ATTENDANCE_CONFLICT_CLAUSE}
`;

const SYNC_BATCH_SIZE = 500;

function deduplicateByDateAndRoll(records) {
  const byKey = new Map();
  for (const record of records) {
    byKey.set(`${record.date}::${record.rollNumber}`, record);
  }
  return Array.from(byKey.values());
}

/**
 * Data access repository for attendance records.
 */
export function createAttendanceRepository(db = defaultDb) {
  return {
    async findByDate(date) {
      const { rows } = await db.query(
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
      return rows;
    },

    async findOneByDateAndRoll(date, rollNumber) {
      const { rows } = await db.query(
        `SELECT id, status, checked_in_at AS timestamp, method
         FROM attendance
         WHERE attendance_date = $1::date AND roll_number = $2`,
        [date, rollNumber]
      );
      return rows[0] || null;
    },

    async upsertRecord({ date, rollNumber, status, checkedInAt, method }) {
      await db.query(UPSERT_ATTENDANCE_SQL, [date, rollNumber, status, checkedInAt, method]);
    },

    async syncBatch(records) {
      const uniqueRecords = deduplicateByDateAndRoll(records);

      await db.withTransaction(async (client) => {
        for (let i = 0; i < uniqueRecords.length; i += SYNC_BATCH_SIZE) {
          const chunk = uniqueRecords.slice(i, i + SYNC_BATCH_SIZE);
          const dates = chunk.map((r) => r.date);
          const rollNumbers = chunk.map((r) => r.rollNumber);
          const statuses = chunk.map((r) => r.status);
          const checkedInAts = chunk.map((r) => r.checkedInAt);
          const methods = chunk.map((r) => r.method);

          await client.query(BULK_UPSERT_ATTENDANCE_SQL, [
            dates,
            rollNumbers,
            statuses,
            checkedInAts,
            methods
          ]);
        }
      });

      return records.length;
    }
  };
}

export const attendanceRepository = createAttendanceRepository();
