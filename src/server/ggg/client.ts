import { setTimeout as delay } from 'node:timers/promises';
import { rateLimitWaitSeconds, retryAfterSeconds } from './rate-limit';
import { exchangeResponseSchema, type ExchangeResponse, type Market } from './schema';

const BASE_URL = 'https://web.poecdn.com/api/currency-exchange/poe2';
const MIN_GAP_MS = 2000;
const TIMEOUT_MS = 30_000;
const BACKOFF_MS = [2000, 4000, 8000];
const MAX_RATE_LIMIT_RETRIES = 3;
const DEFAULT_RETRY_AFTER_SECONDS = 60;

export type FetchHourResult =
  | { kind: 'data'; nextChangeId: number; markets: Market[] }
  | { kind: 'end' }
  | { kind: 'error'; reason: 'network' | 'http' | 'invalid'; status?: number; message: string };

export interface GggClient {
  fetchHour(id: number): Promise<FetchHourResult>;
}

export interface GggClientOptions {
  contactEmail: string;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<unknown>;
  now?: () => number;
}

/** Use one instance per process: it keeps the request spacing between calls. */
export function createGggClient(options: GggClientOptions): GggClient {
  const fetchImpl = options.fetch ?? fetch;
  const sleep = options.sleep ?? delay;
  const now = options.now ?? Date.now;
  const userAgent = `exile-ledger/0.1 (contact: ${options.contactEmail})`;

  let earliestNextRequest = 0;
  let queue: Promise<unknown> = Promise.resolve();

  function holdFor(ms: number): void {
    earliestNextRequest = Math.max(earliestNextRequest, now() + ms);
  }

  /** One spaced request. Throws on network failure and timeout. */
  async function send(id: number) {
    const wait = earliestNextRequest - now();
    if (wait > 0) await sleep(wait);
    try {
      const response = await fetchImpl(`${BASE_URL}/${id}`, {
        headers: { 'User-Agent': userAgent },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      holdFor(rateLimitWaitSeconds(response.headers) * 1000);
      return { response, body: await response.text() };
    } finally {
      holdFor(MIN_GAP_MS);
    }
  }

  async function run(id: number): Promise<FetchHourResult> {
    let failures = 0;
    let rateLimited = 0;

    for (;;) {
      let sent: Awaited<ReturnType<typeof send>>;
      try {
        sent = await send(id);
      } catch (error) {
        const backoff = BACKOFF_MS[failures++];
        if (backoff === undefined) {
          const message = error instanceof Error ? error.message : String(error);
          return { kind: 'error', reason: 'network', message };
        }
        holdFor(backoff);
        continue;
      }

      const { response, body } = sent;
      const { status } = response;

      const retryAfter = retryAfterSeconds(response.headers, now());

      if (status === 429) {
        holdFor((retryAfter ?? DEFAULT_RETRY_AFTER_SECONDS) * 1000);
        if (rateLimited++ < MAX_RATE_LIMIT_RETRIES) continue;
      } else if (status >= 500) {
        // holdFor keeps the longer of Retry-After and the backoff.
        holdFor((retryAfter ?? 0) * 1000);
        const backoff = BACKOFF_MS[failures++];
        if (backoff !== undefined) {
          holdFor(backoff);
          continue;
        }
      }

      return interpret(id, status, body);
    }
  }

  return {
    fetchHour(id) {
      // Calls are serialised so that parallel callers cannot skip the spacing.
      const result = queue.then(() => run(id));
      queue = result.catch(() => undefined);
      return result;
    },
  };
}

function parseBody(body: string): ExchangeResponse | undefined {
  try {
    return exchangeResponseSchema.safeParse(JSON.parse(body)).data;
  } catch {
    return undefined;
  }
}

function interpret(id: number, status: number, body: string): FetchHourResult {
  const ok = status >= 200 && status < 300;
  const parsed = ok || status === 404 ? parseBody(body) : undefined;

  // The API answers 404 with a normal body at the end of the stream.
  if (parsed && parsed.next_change_id === id && parsed.markets.length === 0) {
    return { kind: 'end' };
  }
  if (!ok) {
    return { kind: 'error', reason: 'http', status, message: `HTTP ${status}` };
  }
  if (!parsed) {
    return { kind: 'error', reason: 'invalid', status, message: 'Unexpected response body' };
  }
  if (parsed.next_change_id <= id) {
    return { kind: 'error', reason: 'invalid', status, message: 'next_change_id did not advance' };
  }
  return { kind: 'data', nextChangeId: parsed.next_change_id, markets: parsed.markets };
}
