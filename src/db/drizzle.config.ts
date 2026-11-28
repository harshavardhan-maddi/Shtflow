import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';
import { getMigrationConnectionUrl } from './connection.ts';

dotenv.config();

const connectionUrl = getMigrationConnectionUrl(process.env);

function buildDbCredentials() {
  if (connectionUrl) {
    return {
      url: connectionUrl,
    };
  }

  const sqlHost = process.env.SQL_HOST;
  const sqlDbName = process.env.SQL_DB_NAME;
  const user = process.env.SQL_ADMIN_USER || process.env.SQL_USER;
  const password = process.env.SQL_ADMIN_PASSWORD || process.env.SQL_PASSWORD;

  if (!sqlHost || !sqlDbName || !user || !password) {
    throw new Error(
      'Database credentials missing: set SUPABASE_DB_URL / DATABASE_URL (for Supabase) or SQL_HOST, SQL_DB_NAME, SQL_ADMIN_USER, and SQL_ADMIN_PASSWORD.',
    );
  }

  return {
    host: sqlHost,
    user,
    password,
    database: sqlDbName,
    ssl: false,
  };
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: buildDbCredentials(),
  verbose: true,
});
