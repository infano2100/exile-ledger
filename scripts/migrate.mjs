// Applies the migrations in drizzle/ to DATABASE_URL. Run with `npm run db:migrate`.
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: url, connectionTimeoutMillis: 15_000 });
try {
  await migrate(drizzle(pool), { migrationsFolder: 'drizzle' });
  console.log('Migrations applied');
} catch (error) {
  // Only the message: the error object can carry connection details.
  const cause = error instanceof Error ? (error.cause ?? error) : error;
  console.error(`Migration failed: ${cause instanceof Error ? cause.message : 'unknown error'}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
