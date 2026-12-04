import { env } from '../config/env.js';

const LOG_PRIORITY = Object.freeze({
  silent: 0,
  error: 1,
  warn: 2,
  info: 3,
  debug: 4
});

function serializeMeta(meta) {
  if (!meta || typeof meta !== 'object') {
    return undefined;
  }

  const normalized = {};
  for (const [key, value] of Object.entries(meta)) {
    if (value instanceof Error) {
      normalized[key] = {
        name: value.name,
        message: value.message,
        code: value.code,
        ...(env.isProduction ? {} : { stack: value.stack })
      };
    } else {
      normalized[key] = value;
    }
  }
  return normalized;
}

function writeLog(level, message, meta) {
  const configuredPriority = LOG_PRIORITY[env.logLevel] ?? LOG_PRIORITY.info;
  if (LOG_PRIORITY[level] > configuredPriority) {
    return;
  }

  const timestamp = new Date().toISOString();
  const normalizedMeta = serializeMeta(meta);
  const entry = {
    timestamp,
    level,
    message,
    ...(normalizedMeta ? { meta: normalizedMeta } : {})
  };

  const output = env.isProduction
    ? JSON.stringify(entry)
    : `[${timestamp}] ${level.toUpperCase()}: ${message}${normalizedMeta ? ` ${JSON.stringify(normalizedMeta)}` : ''}`;

  if (level === 'error') {
    console.error(output);
  } else if (level === 'warn') {
    console.warn(output);
  } else {
    console.log(output);
  }
}

export const logger = Object.freeze({
  error: (message, meta) => writeLog('error', message, meta),
  warn: (message, meta) => writeLog('warn', message, meta),
  info: (message, meta) => writeLog('info', message, meta),
  debug: (message, meta) => writeLog('debug', message, meta)
});
