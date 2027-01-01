import type { PriceCache } from './cache';
import type { PriceRepository } from './db/repository';
import type { GggClient } from './ggg/client';
import { parseHourVolume } from './ggg/parser';
import { errorMessage } from './log';

const HOUR_SECONDS = 3600;
const PROGRESS_EVERY = 50;

export interface FetcherDeps {
  client: GggClient;
  repository: Pick<PriceRepository, 'latestHour' | 'upsert'>;
  cache: PriceCache;
  league: string;
  backfillStartId: number;
  now?: () => number;
}

export interface RoundResult {
  stopped: 'caught-up' | 'api-error' | 'database-error';
  saved: number;
}

const iso = (id: number) => new Date(id * 1000).toISOString();

/**
 * Fetches every finished hour that is not stored yet. It stops at the first
 * failure so that no hour is skipped; the next round starts from the database.
 */
export async function runFetchRound(deps: FetcherDeps): Promise<RoundResult> {
  const { client, repository, cache, league, backfillStartId } = deps;
  const now = deps.now ?? Date.now;
  let saved = 0;

  const databaseError = (error: unknown): RoundResult => {
    console.error(`Database error: ${errorMessage(error)}`);
    return { stopped: 'database-error', saved };
  };

  let id: number;
  try {
    const latest = await repository.latestHour(league);
    id = latest ? latest.getTime() / 1000 + HOUR_SECONDS : backfillStartId;
  } catch (error) {
    return databaseError(error);
  }

  while ((id + HOUR_SECONDS) * 1000 <= now()) {
    const result = await client.fetchHour(id);
    if (result.kind === 'end') break;
    if (result.kind === 'error') {
      console.error(`Could not fetch ${iso(id)}: ${result.message}`);
      return { stopped: 'api-error', saved };
    }

    const { markets, nextChangeId } = result;
    const jumped = nextChangeId > id + HOUR_SECONDS;
    if (jumped) console.warn(`No data between ${iso(id)} and ${iso(nextChangeId)}`);

    // An empty response that jumps ahead is a missing hour, not an hour without trades.
    if (!(jumped && markets.length === 0)) {
      const { divineVolume, exaltedVolume, leagueSeen } = parseHourVolume(markets, league);
      if (!leagueSeen) {
        console.warn(`League "${league}" is not in ${iso(id)}; check LEAGUE_NAME`);
      }
      const row = { league, hourStart: new Date(id * 1000), divineVolume, exaltedVolume };
      try {
        await repository.upsert(row);
      } catch (error) {
        return databaseError(error);
      }
      cache.put(row);
      saved++;
      if (saved % PROGRESS_EVERY === 0) console.log(`Saved ${saved} hours, up to ${iso(id)}`);
    }

    id = nextChangeId;
  }

  if (saved > 0) console.log(`Caught up: saved ${saved} hours`);
  return { stopped: 'caught-up', saved };
}
