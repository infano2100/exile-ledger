import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkConfigOrExit } from './startup';

const valid = {
  DATABASE_URL: 'postgresql://user:secret-password@host:5432/db',
  LEAGUE_NAME: 'Conquerors of Wraeclast',
  BACKFILL_START_ID: '1797015600',
  CONTACT_EMAIL: 'someone@example.com',
};

describe('checkConfigOrExit', () => {
  const exit = vi.fn();
  const log = vi.fn();

  beforeEach(() => {
    vi.spyOn(process, 'exit').mockImplementation(exit as unknown as typeof process.exit);
    vi.spyOn(console, 'error').mockImplementation(log);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    exit.mockReset();
    log.mockReset();
  });

  it('keeps running when the configuration is valid', () => {
    checkConfigOrExit(valid);

    expect(exit).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it('exits with code 1 and names the variable without printing values', () => {
    checkConfigOrExit({
      ...valid,
      DATABASE_URL: 'mysql://user:secret-password@host/db',
      CONTACT_EMAIL: 'private-value',
    });

    expect(exit).toHaveBeenCalledExactlyOnceWith(1);
    const output = log.mock.calls.flat().join('\n');
    expect(output).toContain('DATABASE_URL');
    expect(output).toContain('CONTACT_EMAIL');
    expect(output).not.toContain('secret-password');
    expect(output).not.toContain('private-value');
  });
});
