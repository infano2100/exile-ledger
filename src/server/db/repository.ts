import { asc, eq, max, sql } from 'drizzle-orm';
import type { Database } from './client';
import { priceHour } from './schema';

export interface PriceHour {
  league: string;
  hourStart: Date;
  divineVolume: number;
  exaltedVolume: number;
}

export function createPriceRepository(db: Database) {
  return {
    /** Saving the same league and hour again replaces the volumes (AC1). */
    async upsert(row: PriceHour): Promise<void> {
      await db
        .insert(priceHour)
        .values(row)
        .onConflictDoUpdate({
          target: [priceHour.league, priceHour.hourStart],
          set: {
            divineVolume: row.divineVolume,
            exaltedVolume: row.exaltedVolume,
            fetchedAt: sql`now()`,
          },
        });
    },

    async latestHour(league: string): Promise<Date | null> {
      const [result] = await db
        .select({ hourStart: max(priceHour.hourStart) })
        .from(priceHour)
        .where(eq(priceHour.league, league));
      return result?.hourStart ?? null;
    },

    /** Every stored hour of the league, oldest first. */
    async loadLeague(league: string): Promise<PriceHour[]> {
      return db
        .select({
          league: priceHour.league,
          hourStart: priceHour.hourStart,
          divineVolume: priceHour.divineVolume,
          exaltedVolume: priceHour.exaltedVolume,
        })
        .from(priceHour)
        .where(eq(priceHour.league, league))
        .orderBy(asc(priceHour.hourStart));
    },
  };
}

export type PriceRepository = ReturnType<typeof createPriceRepository>;
