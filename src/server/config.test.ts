import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';

const valid = {
  DATABASE_URL: 'postgresql://user:secret-password@host:5432/db',
  LEAGUE_NAME: 'Conquerors of Wraeclast',
  BACKFILL_START_ID: '1797015600',
  CONTACT_EMAIL: 'someone@example.com',
};

function errorFor(env: Record<string, string | undefined>): string {
  try {
    loadConfig(env);
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error('expected loadConfig to throw');
}

describe('loadConfig', () => {
  it('returns typed values for a complete environment', () => {
    expect(loadConfig(valid)).toEqual({
      databaseUrl: valid.DATABASE_URL,
      leagueName: 'Conquerors of Wraeclast',
      backfillStartId: 1797015600,
      contactEmail: 'someone@example.com',
    });
  });

  it.each(Object.keys(valid))('rejects a missing %s', (name) => {
    expect(errorFor({ ...valid, [name]: undefined })).toContain(name);
  });

  it.each([
    ['DATABASE_URL', 'https://host/db'],
    ['DATABASE_URL', 'not a url'],
    ['LEAGUE_NAME', ''],
    ['LEAGUE_NAME', 'Conquerors of Wraeclast '],
    ['BACKFILL_START_ID', 'abc'],
    ['BACKFILL_START_ID', '1797015601'],
    ['BACKFILL_START_ID', '1.7970156e9'],
    ['CONTACT_EMAIL', 'nobody'],
  ])('rejects %s = %j', (name, value) => {
    expect(errorFor({ ...valid, [name]: value })).toContain(name);
  });

  it('reports every problem at once', () => {
    const message = errorFor({});
    for (const name of Object.keys(valid)) expect(message).toContain(name);
  });

  it('never puts values in the error message', () => {
    const message = errorFor({
      ...valid,
      DATABASE_URL: 'mysql://user:secret-password@host/db',
      CONTACT_EMAIL: 'private-value',
    });
    expect(message).not.toContain('secret-password');
    expect(message).not.toContain('private-value');
  });
});
