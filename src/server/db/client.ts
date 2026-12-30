import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

export type Database = NodePgDatabase;

export function createDatabase(connectionString: string) {
  const pool = new Pool({
    connectionString,
    // Neon may need a moment to wake up.
    connectionTimeoutMillis: 15_000,
    // Let go of idle connections quickly so that Neon can sleep.
    idleTimeoutMillis: 10_000,
    max: 5,
  });
  // Without a listener, a connection dropped by the server while idle would end the process.
  pool.on('error', (error) => console.warn(`Idle database connection lost: ${error.message}`));

  return { db: drizzle(pool), close: () => pool.end() };
}
