import { sql } from 'drizzle-orm';
import { bigint, check, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

export const priceHour = pgTable(
  'price_hour',
  {
    league: text('league').notNull(),
    hourStart: timestamp('hour_start', { withTimezone: true }).notNull(),
    divineVolume: bigint('divine_volume', { mode: 'number' }).notNull(),
    exaltedVolume: bigint('exalted_volume', { mode: 'number' }).notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.league, table.hourStart] }),
    check('price_hour_divine_volume_check', sql`${table.divineVolume} >= 0`),
    check('price_hour_exalted_volume_check', sql`${table.exaltedVolume} >= 0`),
  ],
);
