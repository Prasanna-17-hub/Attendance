import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const { Pool, Client, types } = pg;

// Return PostgreSQL DATE (OID 1082) as plain YYYY-MM-DD strings without timezone shift
types.setTypeParser(1082, (val) => val);

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER || 'postgres',
  password: String(process.env.DB_PASSWORD ?? ''),
  database: process.env.DB_NAME || 'Smart_attendance'
};

export let activeDatabaseName = dbConfig.database;
export let pool = createPoolForDatabase(activeDatabaseName);

function createPoolForDatabase(databaseName) {
  return new Pool({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
    database: databaseName,
    max: 10,
    idleTimeoutMillis: 30000
  });
}

export async function testDatabaseConnection() {
  if (!dbConfig.password && dbConfig.password !== '') {
    throw new Error('DB_PASSWORD is missing in backend/.env');
  }
  const client = await pool.connect();
  try {
    await client.query('SELECT 1');
    return true;
  } finally {
    client.release();
  }
}

/**
 * Ensures the target PostgreSQL database (`Smart_attendance` or case-insensitive match) exists,
 * creates `students` and `attendance` tables if missing, and seeds the CSBS roster.
 */
export async function initializeDatabase() {
  try {
    await testDatabaseConnection();
  } catch (err) {
    const msg = String(err?.message || '');
    if (err.code === '28P01' || msg.includes('SCRAM') || msg.includes('password')) {
      throw new Error(
        `PostgreSQL login failed for user "${dbConfig.user}". Please set your PostgreSQL password in backend/.env (DB_PASSWORD=...)`
      );
    }

    // 3D000 = database does not exist yet
    if (err.code === '3D000') {
      const adminClient = new Client({
        host: dbConfig.host,
        port: dbConfig.port,
        user: dbConfig.user,
        password: dbConfig.password,
        database: process.env.DB_MAINTENANCE || 'postgres'
      });
      await adminClient.connect();
      try {
        const { rows } = await adminClient.query(
          'SELECT datname FROM pg_database WHERE LOWER(datname) = LOWER($1) LIMIT 1',
          [dbConfig.database]
        );

        if (rows.length > 0) {
          activeDatabaseName = rows[0].datname;
          await pool.end().catch(() => {});
          pool = createPoolForDatabase(activeDatabaseName);
          console.log(`Matched existing PostgreSQL database "${activeDatabaseName}"`);
        } else {
          const safeDbName = dbConfig.database.replace(/"/g, '""');
          await adminClient.query(`CREATE DATABASE "${safeDbName}"`);
          console.log(`Created PostgreSQL database "${dbConfig.database}"`);
        }
      } finally {
        await adminClient.end();
      }
    } else {
      throw err;
    }
  }

  const schemaSql = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(schemaSql);
  console.log(`PostgreSQL tables & CSBS seed verified in "${activeDatabaseName}"`);
}
