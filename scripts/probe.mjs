// One-off probe of the GGG Currency Exchange API (Task 1).
// Usage: node --env-file=.env scripts/probe.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';

const BASE_URL = 'https://web.poecdn.com/api/currency-exchange/poe2';
const DIVINE = 'Metadata/Items/Currency/CurrencyModValues';
const EXALTED = 'Metadata/Items/Currency/CurrencyAddModToRare';
const GREATER_EXALTED = 'Metadata/Items/Currency/CurrencyAddModToRare2';
const LEAGUE = process.env.LEAGUE_NAME || 'Conquerors of Wraeclast';
// Earlier than the first hour of PoE2 history (Dec 2024).
const PRE_HISTORY_ID = 1699999200;
const REQUEST_GAP_MS = 2000;
const HOUR = 3600;

const contact = process.env.CONTACT_EMAIL;
if (!contact) {
  console.error('CONTACT_EMAIL is not set. Add it to .env first.');
  process.exit(1);
}

let requestCount = 0;

async function request(id) {
  if (requestCount++ > 0) await sleep(REQUEST_GAP_MS);
  const response = await fetch(`${BASE_URL}/${id}`, {
    headers: { 'User-Agent': `exile-ledger/0.1 (contact: ${contact})` },
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();

  console.log(`\nGET ${BASE_URL}/${id}`);
  console.log(`  status: ${response.status}`);
  console.log(`  size: ${Buffer.byteLength(text)} bytes (decoded)`);
  for (const [name, value] of response.headers) {
    if (name.startsWith('x-rate-limit') || name === 'retry-after' || name === 'content-encoding') {
      console.log(`  ${name}: ${value}`);
    }
  }
  return { ok: response.ok, status: response.status, text };
}

// No retries: any failure here stops the probe.
function parse({ ok, status, text }) {
  if (!ok) throw new Error(`Request failed with status ${status}: ${text.slice(0, 200)}`);
  return JSON.parse(text);
}

const iso = (id) => new Date(id * 1000).toISOString();
const has = (market, item) => market.market_pair.includes(item);
const isDivineExalted = (market) => has(market, DIVINE) && has(market, EXALTED);

if (new Date().getUTCMinutes() < 10) {
  console.warn('Warning: run after minute 10, the last hour may not be published yet.');
}

const currentHour = Math.floor(Date.now() / 1000 / HOUR) * HOUR;
const lastHour = currentHour - HOUR;

console.log(`Last completed hour: ${lastHour} (${iso(lastHour)})`);
const last = parse(await request(lastHour));
const markets = last.markets ?? [];
console.log(`  next_change_id: ${last.next_change_id} (id + ${last.next_change_id - lastHour})`);
console.log(`  markets: ${markets.length}`);
console.log(`  leagues: ${JSON.stringify([...new Set(markets.map((m) => m.league))])}`);

const rows = markets.filter((m) => m.league === LEAGUE && isDivineExalted(m));
console.log(`\nDivine/Exalted rows in "${LEAGUE}": ${rows.length}`);
console.log(JSON.stringify(rows, null, 2));
const divine = rows[0]?.volume_traded?.[DIVINE] ?? 0;
const exalted = rows[0]?.volume_traded?.[EXALTED] ?? 0;
console.log(`Price (Exalted per Divine): ${divine && exalted ? exalted / divine : null}`);

console.log(`\nCurrent (unfinished) hour: ${currentHour} (${iso(currentHour)})`);
const currentResponse = await request(currentHour);
// The API answers 404 with a normal body at the end of the stream (see design.md).
const current =
  currentResponse.status === 404 ? JSON.parse(currentResponse.text) : parse(currentResponse);
console.log(`  next_change_id: ${current.next_change_id}`);
console.log(`  markets: ${current.markets?.length ?? 0}`);
console.log(
  current.next_change_id === currentHour && !current.markets?.length
    ? 'Result: id is the START of the data hour.'
    : 'Result: UNEXPECTED. The "id = start of hour" assumption does not hold, check design.md.',
);

const sameLeague = markets.filter((m) => m.league === LEAGUE);
const fixtureMarkets = [
  rows[0],
  sameLeague.find((m) => has(m, GREATER_EXALTED) && has(m, DIVINE)) ??
    sameLeague.find((m) => has(m, GREATER_EXALTED)),
  markets.find((m) => m.league !== LEAGUE && isDivineExalted(m)),
  sameLeague.find((m) => !has(m, DIVINE) && !has(m, EXALTED) && !has(m, GREATER_EXALTED)),
].filter(Boolean);
const fixturePath = `fixtures/currency-exchange-${lastHour}.json`;
await mkdir('fixtures', { recursive: true });
await writeFile(
  fixturePath,
  `${JSON.stringify({ next_change_id: last.next_change_id, markets: fixtureMarkets }, null, 2)}\n`,
);
console.log(`\nFixture: ${fixturePath} (${fixtureMarkets.length} of 4 expected rows)`);

console.log('\nId older than the history:');
const old = await request(PRE_HISTORY_ID);
console.log(`  body (first 300 chars): ${old.text.slice(0, 300)}`);
