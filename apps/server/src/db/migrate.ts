import { createDatabase } from './client.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is required to apply database migrations.');
  process.exitCode = 1;
} else {
  const database = createDatabase(databaseUrl);
  try {
    await database.runMigrations();
    console.log('PostgreSQL migrations verified/applied successfully.');
  } catch (error) {
    console.error('PostgreSQL migrations failed:', error instanceof Error ? error.message : 'Unknown error');
    process.exitCode = 1;
  } finally {
    await database.close();
  }
}
