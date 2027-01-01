import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPriceCache, loadCache } from './cache';
import { createDatabase } from './db/client';
import { assertLocalDatabase } from './db/local-only';
import { createPriceRepository } from './db/repository';
import { runFetchRound } from './fetcher';

const url =
  process.env.TEST_DATABASE_URL ??
  'postgresql://postgres:postgres@127.0.0.1:5433/exile_ledger_test';
assertLocalDatabase(url);

const { db, close } = createDatabase(url);
const repository = createPriceRepository(db);

const LEAGUE = 'Conquerors of Wraeclast';
const START = Date.UTC(2026, 11, 26, 10) / 1000;

/** One process: an empty cache loaded from the database, then one round at `hoursLater`. */
async function runProcess(hoursLater: number) {
  const requested: number[] = [];
  const cache = createPriceCache();
  await loadCache(cache, () => repository.loadLeague(LEAGUE));
  await runFetchRound({
    client: {
      async fetchHour(id) {
        requested.push((id - START) / 3600);
        return { kind: 'data', nextChangeId: id + 3600, markets: [] };
      },
    },
    repository,
    cache,
    league: LEAGUE,
    backfillStartId: START,
    now: () => (START + hoursLater * 3600) * 1000,
  });
  const state = cache.state();
  return { requested, cached: state.status === 'ready' ? state.rows : [] };
}

beforeAll(() => migrate(db, { migrationsFolder: 'drizzle' }));
beforeEach(async () => {
  await db.execute(sql`TRUNCATE price_hour`);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterAll(close);

describe('catching up', () => {
  it('fetches the hours missed while the app was off (AC2)', async () => {
    expect((await runProcess(2)).requested).toEqual([0, 1]);

    const restarted = await runProcess(5);

    expect(restarted.requested).toEqual([2, 3, 4]);
    expect(restarted.cached).toEqual(await repository.loadLeague(LEAGUE));
    expect(restarted.cached).toHaveLength(5);
  });
});
