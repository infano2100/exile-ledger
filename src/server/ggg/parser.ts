import type { Market } from './schema';

export const DIVINE_ORB = 'Metadata/Items/Currency/CurrencyModValues';
export const EXALTED_ORB = 'Metadata/Items/Currency/CurrencyAddModToRare';

export interface HourVolume {
  divineVolume: number;
  exaltedVolume: number;
  /** False when the league is absent from the whole response. */
  leagueSeen: boolean;
}

/** League name and item IDs are compared exactly; the order of the pair is irrelevant. */
export function parseHourVolume(markets: readonly Market[], leagueName: string): HourVolume {
  const inLeague = markets.filter((market) => market.league === leagueName);
  const row = inLeague.find(
    (market) => market.market_pair.includes(DIVINE_ORB) && market.market_pair.includes(EXALTED_ORB),
  );
  return {
    divineVolume: row?.volume_traded[DIVINE_ORB] ?? 0,
    exaltedVolume: row?.volume_traded[EXALTED_ORB] ?? 0,
    leagueSeen: inLeague.length > 0,
  };
}
