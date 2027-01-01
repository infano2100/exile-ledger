import { loadCache, sharedPriceCache } from './cache';
import type { Config } from './config';
import { createDatabase } from './db/client';
import { createPriceRepository, type PriceRepository } from './db/repository';
import { runFetchRound } from './fetcher';
import { createGggClient, type GggClient } from './ggg/client';
import { startScheduler } from './scheduler';

export interface PriceJobDeps {
  client: GggClient;
  repository: PriceRepository;
}

function createDeps(config: Config): PriceJobDeps {
  return {
    client: createGggClient({ contactEmail: config.contactEmail }),
    repository: createPriceRepository(createDatabase(config.databaseUrl).db),
  };
}

// Dev mode reloads modules, so the "already started" flag cannot be a module variable.
const store = globalThis as typeof globalThis & { exileLedgerJobStarted?: boolean };

/** Loads the cache, then fetches on a schedule. Returns at once; only the first call starts. */
export function startPriceJob(config: Config, deps: (config: Config) => PriceJobDeps = createDeps) {
  if (store.exileLedgerJobStarted) return;
  store.exileLedgerJobStarted = true;

  const { client, repository } = deps(config);
  const cache = sharedPriceCache();
  const { leagueName: league, backfillStartId } = config;

  console.log('Price job started');
  // Fetching before the cache is filled would let the load overwrite newer rows.
  void loadCache(cache, () => repository.loadLeague(league)).then(() =>
    startScheduler(() =>
      runFetchRound({ client, repository, cache, league, backfillStartId }),
    ),
  );
}
