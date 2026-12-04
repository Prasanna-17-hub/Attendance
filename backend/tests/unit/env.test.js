import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildEnvConfig,
  extractDatabaseName,
  parseSslConfig
} from '../../src/config/env.js';

describe('env configuration', () => {
  it('parses DATABASE_URL and extracts target database name', () => {
    const config = buildEnvConfig({
      DATABASE_URL:
        'postgresql://neondb_owner:secret_pw@ep-example-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require'
    });

    assert.equal(config.db.database, 'neondb');
    assert.equal(config.db.connectionTimeoutMs, 10000);
    assert.equal(Boolean(config.db.connectionString), true);
    assert.equal(config.db.ssl, undefined);
  });

  it('rejects malformed DATABASE_URL without leaking credentials', () => {
    assert.throws(
      () => extractDatabaseName('not-a-url-secret_pw', 'Smart_attendance'),
      (err) => {
        assert.match(err.message, /Invalid DATABASE_URL/);
        assert.equal(err.message.includes('secret_pw'), false);
        return true;
      }
    );
  });

  it('parses DB_SSL values consistently', () => {
    assert.equal(parseSslConfig(undefined), undefined);
    assert.equal(parseSslConfig(''), undefined);
    assert.equal(parseSslConfig('false'), false);
    assert.deepEqual(parseSslConfig('true'), { rejectUnauthorized: true });
    assert.deepEqual(parseSslConfig('no-verify'), { rejectUnauthorized: false });
    assert.throws(() => parseSslConfig('invalid'), /Invalid environment variable DB_SSL/);
  });
});
