// The Api on top of Supabase. Every request runs as the signed-in user (role `authenticated`);
// what it may read or write is decided by the grants and policies in sql/migrations/.
import { LISTING_COLUMNS, RATES_COLUMNS, SEARCH_AREA_COLUMNS } from '@/data/schema';
import {
  isAuthApiError,
  isAuthRetryableFetchError,
  type SupabaseSession,
  supabase,
} from '@/lib/supabase';
import { type Api, ApiError, type Session, type SignedUrl } from './types';

const PICTURES_BUCKET = 'property-pictures';
/** The storage server signs at most 1,000 paths per request; stay well below it. */
const SIGN_CHUNK = 500;

/** Postgres "insufficient privilege": a missing grant or a policy that does not match. */
const INSUFFICIENT_PRIVILEGE = '42501';

function toSession(session: SupabaseSession | null): Session | null {
  return session ? { userId: session.user.id, email: session.user.email ?? '' } : null;
}

/** Errors from the database API (PostgREST). Status 0 means the request never got an answer. */
function fromDataError(error: { message: string; code?: string }, status: number): ApiError {
  if (status === 0) {
    return new ApiError('network', error.message);
  }
  if (error.code === INSUFFICIENT_PRIVILEGE || status === 401 || status === 403) {
    return new ApiError('forbidden', error.message);
  }
  return new ApiError('unknown', error.message);
}

function fromAuthError(error: unknown): ApiError {
  const message = error instanceof Error ? error.message : String(error);
  if (isAuthRetryableFetchError(error)) {
    return new ApiError('network', message);
  }
  if (isAuthApiError(error)) {
    if (error.code === 'over_request_rate_limit' || error.status === 429) {
      return new ApiError('rate_limited', message);
    }
    if (
      error.code === 'invalid_credentials' ||
      (error.code === undefined && error.status === 400)
    ) {
      return new ApiError('invalid_credentials', message);
    }
  }
  return new ApiError('unknown', message);
}

export const supabaseApi: Api = {
  async getSession() {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      throw fromAuthError(error);
    }
    return toSession(data.session);
  },

  async signIn(email, password) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      throw fromAuthError(error);
    }
  },

  async signOut() {
    // 'local' ends this browser's session only; a phone that is signed in stays signed in.
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) {
      throw fromAuthError(error);
    }
  },

  onAuthChange(callback) {
    // Only hand the session over: supabase-js forbids awaiting its own calls in this callback.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      callback(toSession(session));
    });
    return () => data.subscription.unsubscribe();
  },

  async fetchRates() {
    const { data, error, status } = await supabase
      .from('current_rates_v')
      .select(RATES_COLUMNS)
      .single();
    if (error) {
      throw fromDataError(error, status);
    }
    return data;
  },

  async fetchSearchArea() {
    const { data, error, status } = await supabase
      .from('search_runs')
      .select(SEARCH_AREA_COLUMNS)
      .order('run_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      throw fromDataError(error, status);
    }
    return data;
  },

  async fetchActiveListingsPage(afterId, limit) {
    let query = supabase
      .from('listings_v')
      .select(LISTING_COLUMNS, afterId === null ? { count: 'exact' } : undefined)
      .is('delisted_at', null);
    if (afterId !== null) {
      query = query.gt('id', afterId);
    }
    const { data, error, status, count } = await query.order('id').limit(limit);
    if (error) {
      throw fromDataError(error, status);
    }
    return { rows: data ?? [], count: count ?? null };
  },

  async signCoverUrls(paths, expiresInSeconds) {
    const chunks: string[][] = [];
    for (let start = 0; start < paths.length; start += SIGN_CHUNK) {
      chunks.push(paths.slice(start, start + SIGN_CHUNK));
    }
    // Every chunk is asked for at the same time: one after another, they were most of the
    // wait for the covers of a first visit. A chunk that fails makes the whole call fail.
    const signed = await Promise.all(
      chunks.map(async (chunk): Promise<SignedUrl[]> => {
        const { data, error } = await supabase.storage
          .from(PICTURES_BUCKET)
          .createSignedUrls(chunk, expiresInSeconds);
        if (error) {
          // storage-js sets no status when no HTTP answer arrived: that is a network failure.
          const status = 'status' in error && typeof error.status === 'number' ? error.status : 0;
          throw fromDataError(error, status);
        }
        // The answer keeps the order of the request; a path that failed has its own error.
        return chunk.map((path, index) => {
          const item = data[index];
          return { path, url: item && !item.error ? item.signedUrl : null };
        });
      }),
    );
    // In the order of `paths`, whichever chunk was answered first.
    return signed.flat();
  },
};
