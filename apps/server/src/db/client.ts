import { resolve } from 'node:path';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import * as schema from './schema.js';

export type CueliaDatabase = ReturnType<typeof drizzle<typeof schema>>;

// Construct explicitly when a persistence module is wired; importing does not connect.
export function createDatabase(connectionString: string) {
  const pool = new Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 10_000,
  });

  pool.on('error', (error) => {
    console.error('Unexpected idle PostgreSQL client error:', error);
  });

  const db = drizzle(pool, { schema });

  return {
    db,
    runMigrations: async (
      migrationsFolder = process.env.CUELIA_MIGRATIONS_DIR ?? resolve('apps/server/drizzle'),
    ) => {
      // Validate every journal entry and SQL file before contacting PostgreSQL.
      if (readMigrationFiles({ migrationsFolder }).length === 0) {
        throw new Error('The release must include at least one database migration.');
      }
      const client = await pool.connect();
      let locked = false;
      try {
        // Serialize all Cuelia migration runners, including development startup.
        await client.query("SET lock_timeout = '60s'");
        await client.query('SELECT pg_advisory_lock($1)', [94721401]);
        locked = true;
        await migrate(drizzle(client), { migrationsFolder });
      } finally {
        try {
          if (locked) await client.query('SELECT pg_advisory_unlock($1)', [94721401]);
        } finally {
          client.release();
        }
      }
      return true;
    },
    checkReady: async () => {
      await pool.query('SELECT 1');
    },
    close: () => pool.end(),
  };
}
