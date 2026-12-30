import { defineConfig } from 'drizzle-kit';

// Used only to generate migration files; it needs no database connection.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/server/db/schema.ts',
  out: './drizzle',
});
