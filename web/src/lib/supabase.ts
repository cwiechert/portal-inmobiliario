// The only module that imports supabase-js. Only api/supabaseApi.ts may import this one.
import { createClient } from '@supabase/supabase-js';
import { readEnv } from '@/lib/env';

export type { Session as SupabaseSession } from '@supabase/supabase-js';
export { isAuthApiError, isAuthRetryableFetchError } from '@supabase/supabase-js';

const env = readEnv();

export const supabase = createClient(env.supabaseUrl, env.publishableKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});
