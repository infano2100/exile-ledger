const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** Database tests delete rows, so they must never reach a remote database such as Neon. */
export function assertLocalDatabase(connectionString: string): void {
  let url: URL | undefined;
  try {
    url = new URL(connectionString);
  } catch {
    // Reported below without echoing the value.
  }
  // `host` in the query string would override the host of the URL.
  const local =
    url &&
    LOCAL_HOSTS.has(url.hostname) &&
    !url.searchParams.has('host') &&
    !url.searchParams.has('hostaddr');
  if (!local) {
    throw new Error('TEST_DATABASE_URL must point to a database on this machine');
  }
}
