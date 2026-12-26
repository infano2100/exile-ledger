import { z } from 'zod';

const HOUR_SECONDS = 3600;

const schema = z.object({
  DATABASE_URL: z.url({
    protocol: /^postgres(ql)?$/,
    error: 'must be a postgresql:// connection string',
  }),
  // Compared exactly against the API, so it is never trimmed or normalised.
  LEAGUE_NAME: z
    .string({ error: 'is required' })
    .regex(/^\S(.*\S)?$/, 'must not be empty or have surrounding spaces'),
  BACKFILL_START_ID: z
    .string({ error: 'is required' })
    .regex(/^[1-9]\d*$/, 'must be a Unix time in seconds')
    .transform(Number)
    .refine((id) => id % HOUR_SECONDS === 0, 'must be the start of an hour'),
  CONTACT_EMAIL: z.email({ error: 'must be an email address' }),
});

export interface Config {
  databaseUrl: string;
  leagueName: string;
  backfillStartId: number;
  contactEmail: string;
}

/** Throws an error that names the invalid variables but never their values. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const result = schema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `  ${issue.path.join('.')}: ${issue.message}`,
    );
    throw new Error(`Invalid configuration:\n${problems.join('\n')}`);
  }
  return {
    databaseUrl: result.data.DATABASE_URL,
    leagueName: result.data.LEAGUE_NAME,
    backfillStartId: result.data.BACKFILL_START_ID,
    contactEmail: result.data.CONTACT_EMAIL,
  };
}
