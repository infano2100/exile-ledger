export async function register() {
  // Keep the import inside this branch so it is left out of the Edge bundle.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { checkConfigOrExit } = await import('./server/startup');
    checkConfigOrExit(process.env);
  }
}
