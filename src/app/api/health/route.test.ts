import { describe, expect, it } from 'vitest';
import { dynamic, GET } from './route';

describe('GET /api/health', () => {
  it('answers ok', async () => {
    const response = GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('is never cached', () => {
    expect(dynamic).toBe('force-dynamic');
  });
});
