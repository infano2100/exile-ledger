import { loadConfig, type Config } from './config';

/** Stops the process when the configuration is invalid. */
export function checkConfigOrExit(env: Record<string, string | undefined>): Config {
  try {
    return loadConfig(env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Invalid configuration');
    process.exit(1);
  }
}
