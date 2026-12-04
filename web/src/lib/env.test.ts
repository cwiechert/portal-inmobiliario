import { describe, expect, it } from 'vitest';
import { EnvError, parseEnv } from './env';

const url = 'https://abcdefghijklmnop.supabase.co';
const key = 'sb_publishable_AbC123_xyz-9';

function problemOf(raw: { url: unknown; key: unknown }) {
  try {
    parseEnv(raw);
    return null;
  } catch (error) {
    return error instanceof EnvError ? error.problem : 'other';
  }
}

describe('parseEnv', () => {
  it('accepts a project URL and a publishable key', () => {
    expect(parseEnv({ url, key })).toEqual({ supabaseUrl: url, publishableKey: key });
  });

  it('rejects a missing, insecure or non-origin URL', () => {
    expect(problemOf({ url: undefined, key })).toBe('url');
    expect(problemOf({ url: 'http://abcdefghijklmnop.supabase.co', key })).toBe('url');
    expect(problemOf({ url: `${url}/`, key })).toBe('url');
    expect(problemOf({ url: `${url}/rest/v1`, key })).toBe('url');
    expect(problemOf({ url: 'https://<project-ref>.supabase.co', key })).toBe('url');
  });

  it('rejects a secret key with its own message', () => {
    expect(problemOf({ url, key: 'sb_secret_AbC123' })).toBe('secret_key');
  });

  it('rejects a missing or placeholder publishable key', () => {
    expect(problemOf({ url, key: undefined })).toBe('key');
    expect(problemOf({ url, key: '' })).toBe('key');
    expect(problemOf({ url, key: 'sb_publishable_<key>' })).toBe('key');
  });

  it('never puts the value in the error message', () => {
    try {
      parseEnv({ url, key: 'sb_secret_SHOULD_NOT_APPEAR' });
    } catch (error) {
      expect(String(error)).not.toContain('SHOULD_NOT_APPEAR');
    }
  });
});
