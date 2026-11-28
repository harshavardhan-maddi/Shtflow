import type { PoolConfig } from 'pg';

export type DatabaseProvider = 'supabase' | 'postgres_url' | 'cloudsql';

export interface DbEnvLike {
  VERCEL?: string;
  SUPABASE_DB_URL?: string;
  DATABASE_URL?: string;
  DIRECT_URL?: string;
  DATABASE_SSL?: string;
  DATABASE_SSL_REJECT_UNAUTHORIZED?: string;
  SQL_HOST?: string;
  SQL_PORT?: string;
  SQL_USER?: string;
  SQL_PASSWORD?: string;
  SQL_DB_NAME?: string;
}

/**
 * Percent-encodes raw spaces (and trims whitespace) in a PostgreSQL URI so passwords
 * containing spaces work safely with WHATWG URL and node-postgres.
 */
export function normalizePostgresUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return trimmed.replace(/ /g, '%20');
}

export function getPrimaryConnectionUrl(env: DbEnvLike): string | undefined {
  const raw = env.SUPABASE_DB_URL?.trim() || env.DATABASE_URL?.trim();
  return raw ? normalizePostgresUrl(raw) : undefined;
}

export function getMigrationConnectionUrl(env: DbEnvLike): string | undefined {
  const raw =
    env.DIRECT_URL?.trim() ||
    env.SUPABASE_DB_URL?.trim() ||
    env.DATABASE_URL?.trim();
  return raw ? normalizePostgresUrl(raw) : undefined;
}

export function isSupabaseUrl(connectionString: string): boolean {
  const lower = connectionString.toLowerCase();
  return lower.includes('supabase.co') || lower.includes('supabase.com');
}

export function isLocalConnectionUrl(connectionString: string): boolean {
  try {
    const parsed = new URL(connectionString);
    const host = parsed.hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return false;
  }
}

export function resolveDatabaseProvider(env: DbEnvLike): DatabaseProvider {
  const url = getPrimaryConnectionUrl(env);
  if (url) {
    return isSupabaseUrl(url) ? 'supabase' : 'postgres_url';
  }
  return 'cloudsql';
}

/**
 * Strips sslmode query params from the URL when we supply an explicit pg `ssl` object,
 * preventing pg-connection-string from overriding `rejectUnauthorized`.
 */
export function stripSslModeFromUrl(connectionString: string): string {
  try {
    const parsed = new URL(connectionString);
    if (parsed.searchParams.has('sslmode')) {
      parsed.searchParams.delete('sslmode');
      return parsed.toString();
    }
    return connectionString;
  } catch {
    return connectionString;
  }
}

export function resolveSslConfig(
  connectionString: string,
  env: DbEnvLike,
): PoolConfig['ssl'] {
  if (env.DATABASE_SSL?.toLowerCase() === 'false' || env.DATABASE_SSL === '0') {
    return false;
  }
  if (isLocalConnectionUrl(connectionString) && env.DATABASE_SSL?.toLowerCase() !== 'true') {
    return false;
  }
  const strict = env.DATABASE_SSL_REJECT_UNAUTHORIZED?.toLowerCase() === 'true';
  return { rejectUnauthorized: strict };
}

export function resolveDbPoolConfig(env: DbEnvLike): PoolConfig {
  const isServerless = Boolean(env.VERCEL);
  const max = isServerless ? 5 : 10;
  const idleTimeoutMillis = isServerless ? 15000 : 30000;
  const url = getPrimaryConnectionUrl(env);
  if (url) {
    const ssl = resolveSslConfig(url, env);
    return {
      connectionString: ssl ? stripSslModeFromUrl(url) : url,
      ssl,
      max,
      idleTimeoutMillis,
      connectionTimeoutMillis: 15000,
    };
  }

  return {
    host: env.SQL_HOST,
    port: env.SQL_PORT ? Number(env.SQL_PORT) : undefined,
    user: env.SQL_USER,
    password: env.SQL_PASSWORD,
    database: env.SQL_DB_NAME,
    max,
    idleTimeoutMillis,
    connectionTimeoutMillis: 15000,
  };
}
