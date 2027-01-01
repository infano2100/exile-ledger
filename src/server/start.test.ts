import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sharedPriceCache } from './cache';
import type { Config } from './config';
import { startPriceJob, type PriceJobDeps } from './start';

const config: Config = {
  databaseUrl: 'postgresql://unused',
  leagueName: 'Conquerors of Wraeclast',
  backfillStartId: Date.UTC(2026, 11, 26, 10) / 1000,
  contactEmail: 'someone@example.com',
};

beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 26, 11, 30) });
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('startPriceJob', () => {
  it('starts once and fetches only after the cache is ready', async () => {
    let finishLoad = () => {};
    const fetchHour = vi.fn(async () => ({ kind: 'end' as const }));
    const deps = vi.fn(
      (): PriceJobDeps => ({
        client: { fetchHour },
        repository: {
          loadLeague: () => new Promise((resolve) => (finishLoad = () => resolve([]))),
          latestHour: async () => null,
          upsert: async () => {},
        },
      }),
    );

    startPriceJob(config, deps);
    startPriceJob(config, deps);
    await vi.advanceTimersByTimeAsync(0);

    expect(deps).toHaveBeenCalledTimes(1);
    expect(sharedPriceCache().state()).toEqual({ status: 'loading' });
    expect(fetchHour).not.toHaveBeenCalled();

    finishLoad();
    await vi.advanceTimersByTimeAsync(0);

    expect(sharedPriceCache().state()).toEqual({ status: 'ready', rows: [] });
    expect(fetchHour).toHaveBeenCalledTimes(1);
  });
});
