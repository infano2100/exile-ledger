import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Tests that need PostgreSQL run separately: npm run test:db.
    exclude: ['**/node_modules/**', 'src/**/*.db.test.ts'],
  },
});
