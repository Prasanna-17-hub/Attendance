import * as defaultDb from '../config/database.js';

const STUDENT_CONFLICT_CLAUSE = `
  ON CONFLICT (roll_number)
  DO UPDATE SET
    name = EXCLUDED.name,
    department = EXCLUDED.department,
    updated_at = NOW()
`;

const UPSERT_STUDENT_SQL = `
  INSERT INTO students (roll_number, name, department)
  VALUES ($1, $2, $3)
  ${STUDENT_CONFLICT_CLAUSE}
`;

const BULK_UPSERT_STUDENTS_SQL = `
  INSERT INTO students (roll_number, name, department)
  SELECT * FROM UNNEST($1::varchar[], $2::varchar[], $3::varchar[])
  ${STUDENT_CONFLICT_CLAUSE}
`;

const BULK_BATCH_SIZE = 500;

function deduplicateByRollNumber(students) {
  const byRoll = new Map();
  for (const student of students) {
    byRoll.set(student.rollNumber, student);
  }
  return Array.from(byRoll.values());
}

/**
 * Data access repository for student roster operations.
 */
export function createStudentRepository(db = defaultDb) {
  return {
    async findAll({ department } = {}) {
      const sql = department
        ? `SELECT roll_number AS "rollNumber", name, department, created_at AS "createdAt"
           FROM students
           WHERE department = $1
           ORDER BY roll_number ASC`
        : `SELECT roll_number AS "rollNumber", name, department, created_at AS "createdAt"
           FROM students
           ORDER BY roll_number ASC`;

      const params = department ? [department] : [];
      const { rows } = await db.query(sql, params);
      return rows;
    },

    async findByRollNumber(rollNumber) {
      const { rows } = await db.query(
        `SELECT roll_number AS "rollNumber", name, department
         FROM students
         WHERE roll_number = $1`,
        [rollNumber]
      );
      return rows[0] || null;
    },

    async upsert({ rollNumber, name, department }) {
      await db.query(UPSERT_STUDENT_SQL, [rollNumber, name, department]);
      return { rollNumber, name, department };
    },

    async bulkUpsert(students) {
      const uniqueStudents = deduplicateByRollNumber(students);

      await db.withTransaction(async (client) => {
        for (let i = 0; i < uniqueStudents.length; i += BULK_BATCH_SIZE) {
          const chunk = uniqueStudents.slice(i, i + BULK_BATCH_SIZE);
          const rollNumbers = chunk.map((s) => s.rollNumber);
          const names = chunk.map((s) => s.name);
          const departments = chunk.map((s) => s.department);

          await client.query(BULK_UPSERT_STUDENTS_SQL, [rollNumbers, names, departments]);
        }
      });

      return students.length;
    },

    async deleteAll() {
      await db.query('TRUNCATE TABLE attendance, students RESTART IDENTITY');
    },

    async deleteByRollNumber(rollNumber) {
      await db.query('DELETE FROM students WHERE roll_number = $1', [rollNumber]);
    }
  };
}

export const studentRepository = createStudentRepository();
