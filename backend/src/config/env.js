import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(backendRoot, '.env'), quiet: true });

export function parsePositiveInt(rawValue, fallback, varName) {
  if (rawValue === undefined || rawValue === '') {
    return fallback;
  }
  const parsed = Number(rawValue);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid environment variable ${varName}: expected positive integer, received "${rawValue}"`);
  }
  return parsed;
}

export function parseCorsOrigin(rawOrigin) {
  if (!rawOrigin || rawOrigin.trim() === '*') {
    return '*';
  }
  const origins = rawOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return origins.length > 0 ? origins : '*';
}

export function extractDatabaseName(connectionString, fallback) {
  if (!connectionString) {
    return fallback;
  }
  try {
    const parsed = new URL(connectionString);
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
      throw new Error('Unsupported protocol');
    }
    const dbName = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
    return dbName || fallback;
  } catch {
    throw new Error('Invalid DATABASE_URL: expected a valid postgresql:// or postgres:// connection URI');
  }
}

export function parseSslConfig(rawSsl) {
  if (rawSsl === undefined || rawSsl.trim() === '') {
    return undefined;
  }
  const normalized = rawSsl.trim().toLowerCase();
  if (normalized === 'false' || normalized === '0' || normalized === 'disable') {
    return false;
  }
  if (normalized === 'no-verify') {
    return { rejectUnauthorized: false };
  }
  if (normalized === 'true' || normalized === '1' || normalized === 'require') {
    return { rejectUnauthorized: true };
  }
  throw new Error(`Invalid environment variable DB_SSL: expected true, false, or no-verify, received "${rawSsl}"`);
}

export function buildEnvConfig(sourceEnv = process.env) {
  const nodeEnv = (sourceEnv.NODE_ENV || 'development').trim();
  const connectionString = sourceEnv.DATABASE_URL?.trim() || null;
  const fallbackDbName = (sourceEnv.DB_NAME || 'Smart_attendance').trim();

  return Object.freeze({
    backendRoot,
    nodeEnv,
    isProduction: nodeEnv === 'production',
    isTest: nodeEnv === 'test',
    port: parsePositiveInt(sourceEnv.PORT, 5000, 'PORT'),
    host: (sourceEnv.HOST || '0.0.0.0').trim(),
    corsOrigin: parseCorsOrigin(sourceEnv.CORS_ORIGIN),
    jsonBodyLimit: (sourceEnv.JSON_BODY_LIMIT || '2mb').trim(),
    logLevel: (sourceEnv.LOG_LEVEL || (nodeEnv === 'test' ? 'silent' : 'info')).trim().toLowerCase(),
    db: Object.freeze({
      connectionString,
      ssl: parseSslConfig(sourceEnv.DB_SSL),
      host: (sourceEnv.DB_HOST || 'localhost').trim(),
      port: parsePositiveInt(sourceEnv.DB_PORT, 5432, 'DB_PORT'),
      maintenanceDatabase: (sourceEnv.DB_MAINTENANCE || 'postgres').trim(),
      user: (sourceEnv.DB_USER || 'postgres').trim(),
      password: String(sourceEnv.DB_PASSWORD ?? ''),
      database: extractDatabaseName(connectionString, fallbackDbName),
      maxPoolSize: parsePositiveInt(sourceEnv.DB_POOL_MAX, 10, 'DB_POOL_MAX'),
      idleTimeoutMs: parsePositiveInt(sourceEnv.DB_IDLE_TIMEOUT_MS, 30000, 'DB_IDLE_TIMEOUT_MS'),
      connectionTimeoutMs: parsePositiveInt(
        sourceEnv.DB_CONNECTION_TIMEOUT_MS,
        10000,
        'DB_CONNECTION_TIMEOUT_MS'
      )
    }),
    n8n: Object.freeze({
      webhookUrl: sourceEnv.N8N_WEBHOOK_URL?.trim() || null,
      webhookMethod:
        (sourceEnv.N8N_WEBHOOK_METHOD || 'GET').trim().toUpperCase() === 'POST' ? 'POST' : 'GET',
      webhookSecret: sourceEnv.N8N_WEBHOOK_SECRET?.trim() || null,
      hodEmail: sourceEnv.HOD_EMAIL?.trim() || null,
      timeoutMs: parsePositiveInt(sourceEnv.N8N_TIMEOUT_MS, 10000, 'N8N_TIMEOUT_MS')
    })
  });
}

export const env = buildEnvConfig();
