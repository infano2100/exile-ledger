import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/currency-exchange-1798279200.json';
import { DIVINE_ORB, EXALTED_ORB, parseHourVolume } from './parser';
import { exchangeResponseSchema, type Market } from './schema';

const LEAGUE = 'Conquerors of Wraeclast';
const GREATER_EXALTED = 'Metadata/Items/Currency/CurrencyAddModToRare2';
const { markets } = exchangeResponseSchema.parse(fixture);

function market(league: string, first: string, second: string, a: number, b: number): Market {
  return { league, market_pair: [first, second], volume_traded: { [first]: a, [second]: b } };
}

describe('parseHourVolume', () => {
  it('reads the Divine/Exalted row from a real response', () => {
    expect(parseHourVolume(markets, LEAGUE)).toEqual({
      divineVolume: 14019,
      exaltedVolume: 4880490,
      leagueSeen: true,
    });
  });

  it('returns zero volumes when the row is absent', () => {
    const others = markets.filter((m) => !m.market_pair.includes(EXALTED_ORB));
    expect(parseHourVolume(others, LEAGUE)).toEqual({
      divineVolume: 0,
      exaltedVolume: 0,
      leagueSeen: true,
    });
  });

  it('does not depend on the order of the pair', () => {
    const swapped = [market(LEAGUE, EXALTED_ORB, DIVINE_ORB, 3000, 10)];
    expect(parseHourVolume(swapped, LEAGUE)).toMatchObject({
      divineVolume: 10,
      exaltedVolume: 3000,
    });
  });

  it('does not take Greater Exalted for Exalted', () => {
    const greater = [market(LEAGUE, DIVINE_ORB, GREATER_EXALTED, 647, 35239)];
    expect(parseHourVolume(greater, LEAGUE)).toMatchObject({ divineVolume: 0, exaltedVolume: 0 });
  });

  it.each([`HC ${LEAGUE}`, 'Early Access', LEAGUE.toLowerCase()])(
    'ignores the pair in league %j',
    (league) => {
      const other = [market(league, DIVINE_ORB, EXALTED_ORB, 3, 7199)];
      expect(parseHourVolume(other, LEAGUE)).toEqual({
        divineVolume: 0,
        exaltedVolume: 0,
        leagueSeen: false,
      });
    },
  );
});
