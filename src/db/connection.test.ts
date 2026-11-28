import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getMigrationConnectionUrl,
  isSupabaseUrl,
  resolveDatabaseProvider,
  resolveDbPoolConfig,
  stripSslModeFromUrl,
} from './connection.ts';

test('resolveDbPoolConfig configures Supabase pooler URI with SSL and strips sslmode conflict', () => {
  const env = {
    SUPABASE_DB_URL:
      'postgresql://postgres.abc123:secretpass@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?sslmode=require',
  };

  assert.equal(resolveDatabaseProvider(env), 'supabase');
  assert.equal(isSupabaseUrl(env.SUPABASE_DB_URL), true);

  const cfg = resolveDbPoolConfig(env);
  assert.equal(
    cfg.connectionString,
    'postgresql://postgres.abc123:secretpass@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres',
  );
  assert.deepEqual(cfg.ssl, { rejectUnauthorized: false });
});

test('resolveDbPoolConfig supports DATABASE_URL and strict SSL override', () => {
  const env = {
    DATABASE_URL: 'postgresql://postgres:pass@db.xyz999.supabase.co:5432/postgres',
    DATABASE_SSL_REJECT_UNAUTHORIZED: 'true',
  };

  assert.equal(resolveDatabaseProvider(env), 'supabase');
  const cfg = resolveDbPoolConfig(env);
  assert.deepEqual(cfg.ssl, { rejectUnauthorized: true });
});

test('getMigrationConnectionUrl prefers DIRECT_URL over pooled SUPABASE_DB_URL', () => {
  const env = {
    SUPABASE_DB_URL: 'postgresql://postgres.ref:pass@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres',
    DIRECT_URL: 'postgresql://postgres:pass@db.ref.supabase.co:5432/postgres',
  };

  assert.equal(
    getMigrationConnectionUrl(env),
    'postgresql://postgres:pass@db.ref.supabase.co:5432/postgres',
  );
});

test('resolveDbPoolConfig disables SSL for localhost URLs and falls back cleanly to Cloud SQL env vars', () => {
  const localCfg = resolveDbPoolConfig({
    DATABASE_URL: 'postgresql://postgres:pass@localhost:5432/shtflow',
  });
  assert.equal(localCfg.ssl, false);
  assert.equal(resolveDatabaseProvider({ DATABASE_URL: 'postgresql://postgres:pass@localhost:5432/shtflow' }), 'postgres_url');

  const cloudSqlEnv = {
    SQL_HOST: '/app/cloudsql/project:region:instance',
    SQL_USER: 'app_user',
    SQL_PASSWORD: 'pw',
    SQL_DB_NAME: 'shtflow',
  };
  assert.equal(resolveDatabaseProvider(cloudSqlEnv), 'cloudsql');
  const cloudCfg = resolveDbPoolConfig(cloudSqlEnv);
  assert.equal(cloudCfg.host, '/app/cloudsql/project:region:instance');
  assert.equal(cloudCfg.database, 'shtflow');
  assert.equal(stripSslModeFromUrl('postgresql://u:p@host:5432/db?sslmode=require&pgbouncer=true'), 'postgresql://u:p@host:5432/db?pgbouncer=true');
});

test('resolveDbPoolConfig percent-encodes spaces in Supabase passwords cleanly', () => {
  const cfg = resolveDbPoolConfig({
    SUPABASE_DB_URL: 'postgresql://postgres.ref:my pass 2026@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres',
  });
  assert.equal(
    cfg.connectionString,
    'postgresql://postgres.ref:my%20pass%202026@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres',
  );
  assert.deepEqual(cfg.ssl, { rejectUnauthorized: false });
});
