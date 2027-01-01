import { errorMessage } from './log';

const HOUR_MS = 3_600_000;
const OFFSET_MS = 5 * 60_000;

/** Time until the next minute 5 of an hour. */
export function msUntilNextRun(now: number): number {
  return HOUR_MS - ((now - OFFSET_MS) % HOUR_MS);
}

/** Runs now and then at minute 5 of every hour. Rounds never overlap. */
export function startScheduler(run: () => Promise<unknown>): void {
  let running = false;

  async function tick() {
    if (running) return;
    running = true;
    try {
      await run();
    } catch (error) {
      console.error(`Fetch round failed: ${errorMessage(error)}`);
    } finally {
      running = false;
    }
  }

  function schedule() {
    setTimeout(() => {
      schedule();
      void tick();
    }, msUntilNextRun(Date.now()));
  }

  schedule();
  void tick();
}
