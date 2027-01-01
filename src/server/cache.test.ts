import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPriceCache, loadCache, sharedPriceCache } from './cache';
import type { PriceHour } from './db/repository';

const row = (hour: number, divineVolume = 1): PriceHour => ({
  league: 'L',
  hourStart: new Date(Date.UTC(2026, 11, 26, hour)),
  divineVolume,
  exaltedVolume: 100,
});

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('price cache', () => {
  it('is loading until filled, and ready even without rows', () => {
    const cache = createPriceCache();
    expect(cache.state()).toEqual({ status: 'loading' });

    cache.fill([]);
    expect(cache.state()).toEqual({ status: 'ready', rows: [] });
  });

  it('keeps the hours in order and replaces the same hour', () => {
    const cache = createPriceCache();
    cache.fill([row(10), row(12)]);

    cache.put(row(11));
    cache.put(row(13));
    cache.put(row(9));
    cache.put(row(12, 7));

    expect(cache.state()).toEqual({
      status: 'ready',
      rows: [row(9), row(10), row(11), row(12, 7), row(13)],
    });
  });

  it('is the same object for every caller in the process', () => {
    expect(sharedPriceCache()).toBe(sharedPriceCache());
  });
});

describe('loadCache', () => {
  it('stays loading after a failure and tries again, at most 5 minutes apart', async () => {
    const cache = createPriceCache();
    const waits: number[] = [];
    const statuses: string[] = [];
    let attempts = 0;

    await loadCache(
      cache,
      async () => {
        if (++attempts <= 11) throw new Error('database is asleep');
        return [row(10)];
      },
      async (ms) => {
        waits.push(ms);
        statuses.push(cache.state().status);
      },
    );

    expect(new Set(statuses)).toEqual(new Set(['loading']));
    expect(waits.slice(0, 4)).toEqual([1000, 2000, 4000, 8000]);
    expect(waits.slice(-2)).toEqual([300_000, 300_000]);
    expect(cache.state()).toEqual({ status: 'ready', rows: [row(10)] });
  });
});
