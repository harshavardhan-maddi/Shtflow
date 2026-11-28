import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';
import { resolveDatabaseProvider, resolveDbPoolConfig } from './connection.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const dbProvider = resolveDatabaseProvider(process.env);

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(resolveDbPoolConfig(process.env));

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
