const DEFAULT_RETRY_AFTER_SECONDS = 60;

function parseWindows(value: string | null): number[][] {
  if (!value) return [];
  return value.split(',').map((window) => window.trim().split(':').map(Number));
}

/** Seconds to wait before the next request, according to the X-Rate-Limit-* headers. */
export function rateLimitWaitSeconds(headers: Headers): number {
  let wait = 0;
  const rules = headers.get('x-rate-limit-rules')?.split(',') ?? [];
  for (const rule of rules.map((name) => name.trim()).filter(Boolean)) {
    const limits = parseWindows(headers.get(`x-rate-limit-${rule}`));
    const states = parseWindows(headers.get(`x-rate-limit-${rule}-state`));
    for (const [hits, period, restricted] of states) {
      if (restricted !== undefined && restricted > 0) wait = Math.max(wait, restricted);
      const max = limits.find((limit) => limit[1] === period)?.[0];
      if (hits !== undefined && period !== undefined && max !== undefined && hits >= max) {
        wait = Math.max(wait, period);
      }
    }
  }
  return wait;
}

/** Retry-After of a 429, as seconds or an HTTP date. */
export function retryAfterSeconds(headers: Headers, nowMs: number): number {
  const value = headers.get('retry-after')?.trim();
  if (!value) return DEFAULT_RETRY_AFTER_SECONDS;
  if (/^\d+$/.test(value)) return Number(value);
  const date = Date.parse(value);
  if (Number.isNaN(date)) return DEFAULT_RETRY_AFTER_SECONDS;
  return Math.max(0, Math.ceil((date - nowMs) / 1000));
}
