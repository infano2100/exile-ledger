import { describe, expect, it } from 'vitest';
import { rateLimitWaitSeconds, retryAfterSeconds } from './rate-limit';

describe('rateLimitWaitSeconds', () => {
  it('takes the longest wait across rules and windows', () => {
    const headers = new Headers({
      'X-Rate-Limit-Rules': 'ip,client',
      'X-Rate-Limit-Ip': '45:60:120, 240:240:900',
      'X-Rate-Limit-Ip-State': '45:60:0, 240:240:0',
      'X-Rate-Limit-Client': '10:5:10',
      'X-Rate-Limit-Client-State': '10:5:0',
    });
    expect(rateLimitWaitSeconds(headers)).toBe(240);
  });

  it('is zero without rate limit headers', () => {
    expect(rateLimitWaitSeconds(new Headers())).toBe(0);
  });
});

describe('retryAfterSeconds', () => {
  const now = Date.parse('2026-12-26T10:00:00Z');

  it.each([
    ['10', 10],
    ['Sat, 26 Dec 2026 10:00:30 GMT', 30],
    ['Sat, 26 Dec 2026 09:00:00 GMT', 0],
    ['soon', undefined],
  ])('reads %j', (value, expected) => {
    expect(retryAfterSeconds(new Headers({ 'Retry-After': value }), now)).toBe(expected);
  });

  it('is undefined without the header', () => {
    expect(retryAfterSeconds(new Headers(), now)).toBeUndefined();
  });
});
