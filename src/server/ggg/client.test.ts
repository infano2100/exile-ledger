import { describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/currency-exchange-1798279200.json';
import { createGggClient } from './client';

const ID = 1798279200;

function reply(status: number, body: unknown, headers: Record<string, string> = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return new Response(text, { status, headers });
}

const ok = (headers?: Record<string, string>) => reply(200, fixture, headers);

/** A client with a fake clock: sleeping advances time instantly. */
function setup(...replies: (Response | Error)[]) {
  let time = 1_000_000;
  const sleeps: number[] = [];
  const fetch = vi.fn<typeof globalThis.fetch>(async () => {
    const next = replies.shift();
    if (!next) throw new Error('no more replies');
    if (next instanceof Error) throw next;
    return next;
  });
  const client = createGggClient({
    contactEmail: 'someone@example.com',
    fetch,
    now: () => time,
    sleep: async (ms) => {
      sleeps.push(ms);
      time += ms;
    },
  });
  return { client, fetch, sleeps };
}

const timeout = () => new DOMException('The operation timed out', 'TimeoutError');

describe('fetchHour', () => {
  it('returns the markets and sends the User-Agent with a timeout signal', async () => {
    const { client, fetch } = setup(ok());

    const result = await client.fetchHour(ID);

    expect(result).toMatchObject({ kind: 'data', nextChangeId: ID + 3600 });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(`https://web.poecdn.com/api/currency-exchange/poe2/${ID}`);
    expect(init?.headers).toEqual({
      'User-Agent': 'exile-ledger/0.1 (contact: someone@example.com)',
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('waits at least 2 seconds between requests, even for parallel calls', async () => {
    const { client, sleeps } = setup(ok(), ok());

    await Promise.all([client.fetchHour(ID), client.fetchHour(ID)]);

    expect(sleeps).toEqual([2000]);
  });

  it.each([200, 404])('reports the end of the stream (HTTP %i)', async (status) => {
    const { client } = setup(reply(status, { next_change_id: ID, markets: [] }));

    expect(await client.fetchHour(ID)).toEqual({ kind: 'end' });
  });

  it.each([400, 403, 404])('does not retry HTTP %i', async (status) => {
    const { client, fetch } = setup(reply(status, 'nope'));

    expect(await client.fetchHour(ID)).toMatchObject({ kind: 'error', reason: 'http', status });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('waits for Retry-After on 429', async () => {
    const { client, sleeps } = setup(reply(429, '', { 'Retry-After': '10' }), ok());

    expect(await client.fetchHour(ID)).toMatchObject({ kind: 'data' });
    expect(sleeps).toEqual([10_000]);
  });

  it('waits 60 seconds on 429 without Retry-After', async () => {
    const { client, sleeps } = setup(reply(429, ''), ok());

    await client.fetchHour(ID);

    expect(sleeps).toEqual([60_000]);
  });

  it('gives up after 3 retries of 429 and still honours the wait next time', async () => {
    const limited = () => reply(429, '', { 'Retry-After': '30' });
    const { client, fetch, sleeps } = setup(limited(), limited(), limited(), limited(), ok());

    expect(await client.fetchHour(ID)).toMatchObject({ kind: 'error', status: 429 });
    expect(fetch).toHaveBeenCalledTimes(4);

    await client.fetchHour(ID);
    expect(sleeps).toEqual([30_000, 30_000, 30_000, 30_000]);
  });

  it('retries 5xx with exponential backoff', async () => {
    const { client, sleeps } = setup(reply(500, ''), reply(502, ''), reply(503, ''), ok());

    expect(await client.fetchHour(ID)).toMatchObject({ kind: 'data' });
    expect(sleeps).toEqual([2000, 4000, 8000]);
  });

  it('gives up after 3 retries of 5xx', async () => {
    const down = () => reply(503, '');
    const { client, fetch } = setup(down(), down(), down(), down());

    expect(await client.fetchHour(ID)).toMatchObject({ kind: 'error', status: 503 });
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('waits for Retry-After on 5xx when it is longer than the backoff', async () => {
    const { client, sleeps } = setup(reply(503, '', { 'Retry-After': '120' }), ok());

    expect(await client.fetchHour(ID)).toMatchObject({ kind: 'data' });
    expect(sleeps).toEqual([120_000]);
  });

  // The second backoff (4 s) exceeds the minimum gap, so it shows the backoff is applied.
  it.each([
    ['shorter than the backoff', '1'],
    ['unreadable', 'soon'],
  ])('keeps the backoff on 5xx when Retry-After is %s', async (_name, value) => {
    const down = () => reply(503, '', { 'Retry-After': value });
    const { client, sleeps } = setup(down(), down(), ok());

    expect(await client.fetchHour(ID)).toMatchObject({ kind: 'data' });
    expect(sleeps).toEqual([2000, 4000]);
  });

  it('still honours Retry-After of the last 5xx on the next call', async () => {
    const down = () => reply(503, '', { 'Retry-After': '120' });
    const { client, sleeps } = setup(down(), down(), down(), down(), ok());

    expect(await client.fetchHour(ID)).toMatchObject({ kind: 'error', status: 503 });
    await client.fetchHour(ID);

    expect(sleeps).toEqual([120_000, 120_000, 120_000, 120_000]);
  });

  it('retries timeouts and reports a network error when they persist', async () => {
    const { client, fetch } = setup(timeout(), timeout(), timeout(), timeout());

    expect(await client.fetchHour(ID)).toMatchObject({ kind: 'error', reason: 'network' });
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it.each([
    ['not JSON', '<html>'],
    ['missing markets', { next_change_id: ID + 3600 }],
    ['negative volume', { next_change_id: ID + 3600, markets: [negativeMarket()] }],
    ['id not advancing', { next_change_id: ID - 3600, markets: [] }],
  ])('rejects a malformed response without retrying: %s', async (_name, body) => {
    const { client, fetch } = setup(reply(200, body));

    expect(await client.fetchHour(ID)).toMatchObject({ kind: 'error', reason: 'invalid' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the limit is reached', '10:5:0', 5000],
    ['a restriction is active', '11:5:10', 10_000],
    ['there is room left', '1:5:0', 2000],
  ])('spaces the next request when %s', async (_name, state, expected) => {
    const headers = {
      'X-Rate-Limit-Rules': 'client',
      'X-Rate-Limit-Client': '10:5:10',
      'X-Rate-Limit-Client-State': state,
    };
    const { client, sleeps } = setup(ok(headers), ok());

    await client.fetchHour(ID);
    await client.fetchHour(ID);

    expect(sleeps).toEqual([expected]);
  });
});

function negativeMarket() {
  return { league: 'x', market_pair: ['a', 'b'], volume_traded: { a: -1, b: 1 } };
}
