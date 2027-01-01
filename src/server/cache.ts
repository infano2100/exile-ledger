import { setTimeout as delay } from 'node:timers/promises';
import type { PriceHour } from './db/repository';
import { errorMessage } from './log';

const FIRST_RETRY_MS = 1000;
const MAX_RETRY_MS = 5 * 60_000;

export type CacheState =
  | { status: 'loading' }
  | { status: 'ready'; rows: readonly PriceHour[] };

/** The hours of one league, oldest first. `ready` with no rows means there is no data. */
export function createPriceCache() {
  let rows: PriceHour[] | undefined;

  return {
    state(): CacheState {
      return rows ? { status: 'ready', rows } : { status: 'loading' };
    },
    fill(loaded: readonly PriceHour[]): void {
      rows = [...loaded];
    },
    /** Replaces the same hour or inserts it in order. */
    put(row: PriceHour): void {
      if (!rows) throw new Error('The cache is not loaded yet');
      const time = row.hourStart.getTime();
      const index = rows.findLastIndex((existing) => existing.hourStart.getTime() <= time);
      const replaces = rows[index]?.hourStart.getTime() === time;
      rows = rows.toSpliced(replaces ? index : index + 1, replaces ? 1 : 0, row);
    },
  };
}

export type PriceCache = ReturnType<typeof createPriceCache>;

const store = globalThis as typeof globalThis & { exileLedgerCache?: PriceCache };

/**
 * Lives in globalThis because Next.js does not promise that instrumentation and
 * route handlers share one module instance.
 */
export function sharedPriceCache(): PriceCache {
  return (store.exileLedgerCache ??= createPriceCache());
}

/** Retries with exponential backoff until the load succeeds. */
export async function loadCache(
  cache: PriceCache,
  load: () => Promise<PriceHour[]>,
  sleep: (ms: number) => Promise<unknown> = delay,
): Promise<void> {
  let wait = FIRST_RETRY_MS;
  for (;;) {
    try {
      cache.fill(await load());
      return;
    } catch (error) {
      console.warn(`Could not load the cache, retrying in ${wait / 1000}s: ${errorMessage(error)}`);
      await sleep(wait);
      wait = Math.min(wait * 2, MAX_RETRY_MS);
    }
  }
}
