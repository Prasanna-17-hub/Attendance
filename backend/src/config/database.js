import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

const { Pool, Client, types } = pg;

// Return PostgreSQL DATE (OID 1082) as plain YYYY-MM-DD strings without timezone shift
types.setTypeParser(1082, (val) => val);

let activeDatabaseName = env.db.database;
let pool = createPoolForDatabase(activeDatabaseName);

function buildClientBaseConfig(databaseName) {
  const baseConfig = env.db.connectionString
    ? {
        connectionString: env.db.connectionString,
        connectionTimeoutMillis: env.db.connectionTimeoutMs
      }
    : {
        host: env.db.host,
        port: env.db.port,
        user: env.db.user,
        password: env.db.password,
        database: databaseName,
        connectionTimeoutMillis: env.db.connectionTimeoutMs
      };

  if (env.db.ssl !== undefined) {
    baseConfig.ssl = env.db.ssl;
  }

  return baseConfig;
}

function createPoolForDatabase(databaseName) {
  const createdPool = new Pool({
    ...buildClientBaseConfig(databaseName),
    max: env.db.maxPoolSize,
    idleTimeoutMillis: env.db.idleTimeoutMs
  });

  createdPool.on('error', (err) => {
    logger.error('Unexpected idle PostgreSQL pool error', { err });
  });

  return createdPool;
}

export function getPool() {
  return pool;
}

export function getActiveDatabaseName() {
  return activeDatabaseName;
}

export function query(text, params = []) {
  return pool.query(text, params);
}

/**
 * Executes a callback inside an explicit PostgreSQL transaction.
 */
export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      logger.error('Failed to rollback PostgreSQL transaction', { err: rollbackErr });
    }
    throw err;
  } finally {
    client.release();
  }
}

function formatDatabaseConnectionError(err) {
  const msg = String(err?.message || '');
  if (err?.code === '28P01' || msg.includes('SCRAM') || msg.includes('password')) {
    const authHint = env.db.connectionString
      ? 'PostgreSQL login failed. Verify DATABASE_URL credentials in backend/.env'
      : `PostgreSQL login failed for user "${env.db.user}". Configure DB_PASSWORD or DATABASE_URL in backend/.env`;
    const formatted = new Error(authHint);
    formatted.code = err?.code || '28P01';
    return formatted;
  }
  return err;
}

/**
 * Verifies connectivity to the active PostgreSQL database.
 */
export async function testDatabaseConnection() {
  let client;
  try {
    client = await pool.connect();
    await client.query('SELECT 1');
    return true;
  } catch (err) {
    throw formatDatabaseConnectionError(err);
  } finally {
    client?.release();
  }
}

async function ensureTargetDatabaseExists() {
  const adminClient = new Client({
    ...buildClientBaseConfig(env.db.maintenanceDatabase),
    database: env.db.maintenanceDatabase
  });

  try {
    await adminClient.connect();
    const { rows } = await adminClient.query(
      'SELECT datname FROM pg_database WHERE LOWER(datname) = LOWER($1) LIMIT 1',
      [env.db.database]
    );

    if (rows.length > 0) {
      activeDatabaseName = rows[0].datname;
      await pool.end().catch(() => {});
      pool = createPoolForDatabase(activeDatabaseName);
      logger.info(`Matched existing PostgreSQL database "${activeDatabaseName}"`);
      return;
    }

    const safeDbName = env.db.database.replace(/"/g, '""');
    await adminClient.query(`CREATE DATABASE "${safeDbName}"`);
    logger.info(`Created PostgreSQL database "${env.db.database}"`);
  } catch (err) {
    throw formatDatabaseConnectionError(err);
  } finally {
    await adminClient.end().catch(() => {});
  }
}

/**
 * Ensures the target PostgreSQL database exists and applies schema.sql.
 */
export async function initializeDatabase() {
  try {
    await testDatabaseConnection();
  } catch (err) {
    if (err?.code === '3D000') {
      if (env.db.connectionString) {
        throw new Error(
          `Target database "${activeDatabaseName}" in DATABASE_URL does not exist`
        );
      }
      await ensureTargetDatabaseExists();
    } else {
      throw err;
    }
  }

  const schemaPath = path.join(env.backendRoot, 'schema.sql');
  const schemaSql = await fs.readFile(schemaPath, 'utf8');
  await pool.query(schemaSql);
  logger.info(`PostgreSQL schema verified in "${activeDatabaseName}"`);
}

export async function closeDatabase() {
  await pool.end();
}
