import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase } from './client';
import { assertLocalDatabase } from './local-only';
import { createPriceRepository, type PriceHour } from './repository';

const url =
  process.env.TEST_DATABASE_URL ??
  'postgresql://postgres:postgres@127.0.0.1:5433/exile_ledger_test';
assertLocalDatabase(url);

const { db, close } = createDatabase(url);
const repository = createPriceRepository(db);

const LEAGUE = 'Conquerors of Wraeclast';
const HOUR = new Date('2026-12-26T10:00:00Z');

function row(overrides: Partial<PriceHour> = {}): PriceHour {
  return {
    league: LEAGUE,
    hourStart: HOUR,
    divineVolume: 14019,
    exaltedVolume: 4880490,
    ...overrides,
  };
}

/** Drizzle wraps the driver error, which carries the constraint name. */
const violates = (constraint: string) => ({ cause: { constraint } });

beforeAll(() => migrate(db, { migrationsFolder: 'drizzle' }));
beforeEach(() => db.execute(sql`TRUNCATE price_hour`));
afterAll(close);

describe('price repository', () => {
  it('keeps one row when the same hour is saved twice (AC1)', async () => {
    await repository.upsert(row());
    await repository.upsert(row({ divineVolume: 5, exaltedVolume: 1500 }));

    expect(await repository.loadLeague(LEAGUE)).toEqual([
      row({ divineVolume: 5, exaltedVolume: 1500 }),
    ]);
  });

  it('stores an hour without trades as zero volumes', async () => {
    await repository.upsert(row({ divineVolume: 0, exaltedVolume: 0 }));

    expect(await repository.loadLeague(LEAGUE)).toEqual([
      row({ divineVolume: 0, exaltedVolume: 0 }),
    ]);
  });

  it('returns the hours of one league only, oldest first', async () => {
    const later = new Date('2026-12-26T11:00:00Z');
    await repository.upsert(row({ hourStart: later }));
    await repository.upsert(row());
    await repository.upsert(row({ league: `HC ${LEAGUE}`, divineVolume: 3 }));

    expect(await repository.loadLeague(LEAGUE)).toEqual([row(), row({ hourStart: later })]);
  });

  it('finds the latest hour of the league', async () => {
    await repository.upsert(row({ hourStart: new Date('2026-12-26T11:00:00Z') }));
    await repository.upsert(row());
    await repository.upsert(
      row({ league: 'Standard', hourStart: new Date('2026-12-27T00:00:00Z') }),
    );

    expect(await repository.latestHour(LEAGUE)).toEqual(new Date('2026-12-26T11:00:00Z'));
  });

  it('has no latest hour and no rows for an unknown league', async () => {
    await repository.upsert(row());

    expect(await repository.latestHour('Standard')).toBeNull();
    expect(await repository.loadLeague('Standard')).toEqual([]);
  });

  it('keeps the instant in UTC when the session is not in UTC', async () => {
    const bangkokUrl = new URL(url);
    bangkokUrl.searchParams.set('options', '-c timezone=Asia/Bangkok');
    const bangkok = createDatabase(bangkokUrl.toString());

    try {
      const zone = await bangkok.db.execute(sql`SELECT current_setting('TimeZone') AS zone`);
      expect(zone.rows).toEqual([{ zone: 'Asia/Bangkok' }]);

      const local = createPriceRepository(bangkok.db);
      await local.upsert(row({ hourStart: new Date('2026-12-26T17:00:00+07:00') }));

      const stored = await bangkok.db.execute(
        sql`SELECT to_char(hour_start AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS utc FROM price_hour`,
      );
      expect(stored.rows).toEqual([{ utc: '2026-12-26 10:00' }]);
      expect(await local.latestHour(LEAGUE)).toEqual(HOUR);
    } finally {
      await bangkok.close();
    }
  });

  it.each([
    ['divineVolume', 'price_hour_divine_volume_check'],
    ['exaltedVolume', 'price_hour_exalted_volume_check'],
  ])('rejects a negative %s', async (field, constraint) => {
    await expect(repository.upsert(row({ [field]: -1 }))).rejects.toMatchObject(
      violates(constraint),
    );
  });
});
