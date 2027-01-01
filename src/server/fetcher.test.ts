import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPriceCache } from './cache';
import type { PriceHour } from './db/repository';
import { runFetchRound, type FetcherDeps } from './fetcher';
import { createGggClient, type FetchHourResult } from './ggg/client';
import { DIVINE_ORB, EXALTED_ORB } from './ggg/parser';

const LEAGUE = 'Conquerors of Wraeclast';
const START = Date.UTC(2026, 11, 26, 10) / 1000;
const HOUR = 3600;
const hour = (n: number) => START + n * HOUR;
/** Three hours (0, 1, 2) have finished; hour 3 is still running. */
const NOW = (hour(3) + 60) * 1000;

const market = {
  league: LEAGUE,
  market_pair: [DIVINE_ORB, EXALTED_ORB],
  volume_traded: { [DIVINE_ORB]: 2, [EXALTED_ORB]: 700 },
};

const data = (id: number, markets = [market], next = id + HOUR): FetchHourResult => ({
  kind: 'data',
  nextChangeId: next,
  markets,
});

const row = (n: number, divineVolume = 2, exaltedVolume = 700): PriceHour => ({
  league: LEAGUE,
  hourStart: new Date(hour(n) * 1000),
  divineVolume,
  exaltedVolume,
});

function setup(answer: (id: number) => FetchHourResult = data) {
  const stored: PriceHour[] = [];
  const requested: number[] = [];
  const cache = createPriceCache();
  cache.fill([]);
  const deps = {
    client: {
      async fetchHour(id: number) {
        requested.push(id);
        return answer(id);
      },
    },
    repository: {
      latestHour: vi.fn(async () => stored.at(-1)?.hourStart ?? null),
      upsert: vi.fn(async (saved: PriceHour) => void stored.push(saved)),
    },
    cache,
    league: LEAGUE,
    backfillStartId: START,
    now: () => NOW,
  } satisfies FetcherDeps;
  const cached = () => {
    const state = cache.state();
    return state.status === 'ready' ? state.rows : undefined;
  };
  return { deps, stored, requested, cached };
}

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('runFetchRound', () => {
  it('backfills from the start id and stops before the unfinished hour', async () => {
    const { deps, stored, requested, cached } = setup();

    expect(await runFetchRound(deps)).toEqual({ stopped: 'caught-up', saved: 3 });
    expect(requested).toEqual([hour(0), hour(1), hour(2)]);
    expect(stored).toEqual([row(0), row(1), row(2)]);
    expect(cached()).toEqual(stored);
  });

  it('continues after the latest stored hour (AC2)', async () => {
    const { deps, stored, requested } = setup();
    stored.push(row(0));

    await runFetchRound(deps);

    expect(requested).toEqual([hour(1), hour(2)]);
  });

  it('does not save the end of the stream', async () => {
    const { deps, stored } = setup((id) => (id === hour(2) ? { kind: 'end' } : data(id)));

    expect(await runFetchRound(deps)).toEqual({ stopped: 'caught-up', saved: 2 });
    expect(stored).toEqual([row(0), row(1)]);
  });

  it('saves zero volumes for an hour without the pair', async () => {
    const { deps, stored } = setup((id) => data(id, [{ ...market, league: 'Standard' }]));

    await runFetchRound(deps);

    expect(stored[0]).toEqual(row(0, 0, 0));
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('LEAGUE_NAME'));
  });

  it('follows a jump without saving an empty response as zero', async () => {
    const { deps, stored, requested } = setup((id) =>
      id === hour(0) ? data(id, [], hour(2)) : data(id),
    );

    await runFetchRound(deps);

    expect(requested).toEqual([hour(0), hour(2)]);
    expect(stored).toEqual([row(2)]);
  });

  it('saves the hour and follows the jump when the response has markets', async () => {
    const { deps, stored } = setup((id) =>
      id === hour(0) ? data(id, [market], hour(2)) : data(id),
    );

    await runFetchRound(deps);

    expect(stored).toEqual([row(0), row(2)]);
  });

  it('keeps the old data on an API error and retries that hour next round (AC4)', async () => {
    let down = true;
    const { deps, requested, cached } = setup((id) =>
      down && id === hour(1)
        ? { kind: 'error', reason: 'http', status: 503, message: 'HTTP 503' }
        : data(id),
    );

    expect(await runFetchRound(deps)).toEqual({ stopped: 'api-error', saved: 1 });
    expect(cached()).toEqual([row(0)]);

    down = false;
    requested.length = 0;
    await runFetchRound(deps);

    expect(requested).toEqual([hour(1), hour(2)]);
    expect(cached()).toEqual([row(0), row(1), row(2)]);
  });

  it.each([429, 503])('stops the round after the client gives up on %i (AC4)', async (status) => {
    const { deps, cached } = setup();
    const fetch = vi.fn(async () => new Response('', { status }));
    const client = createGggClient({
      contactEmail: 'someone@example.com',
      fetch,
      sleep: async () => {},
    });
    deps.cache.put(row(-1));
    deps.repository.latestHour.mockResolvedValue(row(-1).hourStart);

    expect(await runFetchRound({ ...deps, client })).toEqual({ stopped: 'api-error', saved: 0 });
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(cached()).toEqual([row(-1)]);
  });

  it('leaves the cache alone when the write fails and fetches the hour again', async () => {
    const { deps, requested, cached } = setup();
    deps.repository.upsert.mockRejectedValueOnce(new Error('connection lost'));

    expect(await runFetchRound(deps)).toEqual({ stopped: 'database-error', saved: 0 });
    expect(requested).toEqual([hour(0)]);
    expect(cached()).toEqual([]);

    requested.length = 0;
    await runFetchRound(deps);

    expect(requested).toEqual([hour(0), hour(1), hour(2)]);
  });

  it('asks nothing when the latest hour cannot be read', async () => {
    const { deps, requested } = setup();
    deps.repository.latestHour.mockRejectedValueOnce(new Error('connection lost'));

    expect(await runFetchRound(deps)).toEqual({ stopped: 'database-error', saved: 0 });
    expect(requested).toEqual([]);
  });
});
