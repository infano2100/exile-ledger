import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { msUntilNextRun, startScheduler } from './scheduler';

const at = (time: string) => Date.parse(`2026-12-26T${time}Z`);

beforeEach(() => {
  vi.useFakeTimers({ now: at('10:30:00') });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('msUntilNextRun', () => {
  it.each([
    ['10:00:00', 5 * 60_000],
    ['10:05:00', 60 * 60_000],
    ['10:30:00', 35 * 60_000],
  ])('from %s', (time, expected) => {
    expect(msUntilNextRun(at(time))).toBe(expected);
  });
});

describe('startScheduler', () => {
  it('runs at start and then at minute 5 of every hour', async () => {
    const times: string[] = [];
    startScheduler(async () => void times.push(new Date().toISOString().slice(11, 19)));

    await vi.advanceTimersByTimeAsync(2 * 3_600_000);

    expect(times).toEqual(['10:30:00', '11:05:00', '12:05:00']);
  });

  it('skips a round while the previous one is still running', async () => {
    let finish = () => {};
    const run = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    startScheduler(run);

    await vi.advanceTimersByTimeAsync(2 * 3_600_000);
    expect(run).toHaveBeenCalledTimes(1);

    finish();
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('carries on after a round throws', async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined);
    startScheduler(run);

    await vi.advanceTimersByTimeAsync(3_600_000);

    expect(run).toHaveBeenCalledTimes(2);
  });
});
