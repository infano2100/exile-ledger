export async function register() {
  // Keep the imports inside this branch so they are left out of the Edge bundle.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { checkConfigOrExit } = await import('./server/startup');
    const config = checkConfigOrExit(process.env);
    const { startPriceJob } = await import('./server/start');
    // Not awaited inside: the server takes requests while the backfill runs.
    startPriceJob(config);
  }
}
