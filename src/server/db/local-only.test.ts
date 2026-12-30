import { describe, expect, it } from 'vitest';
import { assertLocalDatabase } from './local-only';

describe('assertLocalDatabase', () => {
  it.each([
    'postgresql://postgres:postgres@127.0.0.1:5433/test',
    'postgresql://postgres:postgres@localhost:5433/test',
    'postgresql://postgres:postgres@[::1]:5433/test',
  ])('accepts %s', (url) => {
    expect(() => assertLocalDatabase(url)).not.toThrow();
  });

  it.each([
    'postgresql://user:secret@ep-example.neon.tech/db',
    'postgresql://user:secret@localhost.example.com/db',
    'postgresql://user:secret@127.0.0.1/db?host=ep-example.neon.tech',
    'not a url with secret',
  ])('rejects a database that is not local, without echoing it: %s', (url) => {
    expect(() => assertLocalDatabase(url)).toThrow(
      /^TEST_DATABASE_URL must point to a database on this machine$/,
    );
  });
});
