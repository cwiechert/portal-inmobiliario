// The two values the browser may know. Both are public by design: the publishable key only names
// the project, and what a request can read is decided by grants and RLS policies in the database.

export type Env = { supabaseUrl: string; publishableKey: string };

export type EnvProblem = 'url' | 'key' | 'secret_key';

export class EnvError extends Error {
  readonly problem: EnvProblem;

  constructor(problem: EnvProblem) {
    super(`Invalid web/.env.local: ${problem}`);
    this.name = 'EnvError';
    this.problem = problem;
  }
}

/** Validates the raw values. The error never repeats a value, so a key cannot leak into a log. */
export function parseEnv(raw: { url: unknown; key: unknown }): Env {
  const { url, key } = raw;
  if (typeof url !== 'string' || !isHttpsOrigin(url)) {
    throw new EnvError('url');
  }
  if (typeof key === 'string' && key.startsWith('sb_secret_')) {
    throw new EnvError('secret_key');
  }
  if (typeof key !== 'string' || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw new EnvError('key');
  }
  return { supabaseUrl: url, publishableKey: key };
}

/** Reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from `web/.env.local`. */
export function readEnv(): Env {
  return parseEnv({
    url: import.meta.env.VITE_SUPABASE_URL,
    key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  });
}

function isHttpsOrigin(value: string): boolean {
  if (!URL.canParse(value)) {
    return false;
  }
  const url = new URL(value);
  return url.protocol === 'https:' && url.origin === value;
}
