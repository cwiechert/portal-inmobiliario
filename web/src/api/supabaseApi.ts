// The Api on top of Supabase. Every request runs as the signed-in user (role `authenticated`);
// what it may read or write is decided by the grants and policies in sql/migrations/.
import {
  LISTING_COLUMNS,
  LISTING_PAGE_COLUMNS,
  PRICE_VERSION_COLUMNS,
  RATES_COLUMNS,
  SEARCH_AREA_COLUMNS,
  USER_STATE_COLUMNS,
} from '@/data/schema';
import {
  isAuthApiError,
  isAuthRetryableFetchError,
  type SupabaseSession,
  supabase,
} from '@/lib/supabase';
import { type Api, ApiError, PICTURE_ID_PATTERN, type Session } from './types';

/** The view of every kind of listing (migration 010). */
const LISTINGS_VIEW = 'all_listings_v';
/** Ids travel in the address of the request: few enough per request to keep it short. */
const IDS_CHUNK = 200;

/** The portal's picture server. The browser asks it for the pictures; this code never does. */
const PICTURE_SERVER = 'https://http2.mlstatic.com';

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

  async fetchActiveListingsPage(operation, part, afterId, limit) {
    let query = supabase
      .from(LISTINGS_VIEW)
      .select(LISTING_COLUMNS, afterId === null ? { count: 'exact' } : undefined)
      .eq('operation', operation)
      .is('delisted_at', null)
      .regexMatch('id', part);
    if (afterId !== null) {
      query = query.gt('id', afterId);
    }
    const { data, error, status, count } = await query.order('id').limit(limit);
    if (error) {
      throw fromDataError(error, status);
    }
    return { rows: data ?? [], count: count ?? null };
  },

  async fetchListingsByIds(ids, operation) {
    const chunks: string[][] = [];
    for (let start = 0; start < ids.length; start += IDS_CHUNK) {
      chunks.push(ids.slice(start, start + IDS_CHUNK));
    }
    const found = await Promise.all(
      chunks.map(async (chunk) => {
        let query = supabase.from(LISTINGS_VIEW).select(LISTING_COLUMNS);
        if (operation !== null) {
          query = query.eq('operation', operation);
        } else {
          // The file of the marks, which somebody waits for: the library asks again for seven
          // seconds before it says that there is no connection.
          query = query.retry(false);
        }
        const { data, error, status } = await query.in('id', chunk);
        if (error) {
          throw fromDataError(error, status);
        }
        return data ?? [];
      }),
    );
    return found.flat();
  },

  async fetchListingPage(id) {
    // One row by its key, and of it the three columns the app shows: the table also holds how
    // the reading of each page went, which is the pipeline's.
    const { data, error, status } = await supabase
      .from('property_pages')
      .select(LISTING_PAGE_COLUMNS)
      .eq('property_id', id)
      .maybeSingle();
    if (error) {
      throw fromDataError(error, status);
    }
    return data;
  },

  async fetchPriceHistory(id) {
    // A listing has a version for each day its card changed: a few, far from the 1,000 rows
    // an answer can hold.
    const { data, error, status } = await supabase
      .from('price_history_v')
      .select(PRICE_VERSION_COLUMNS)
      .eq('property_id', id)
      .order('version');
    if (error) {
      throw fromDataError(error, status);
    }
    return data ?? [];
  },

  async fetchUserStatePage(afterId, limit) {
    // The policies show a user their own rows only: no filter by user is needed here.
    let query = supabase
      .from('user_listing_state')
      .select(USER_STATE_COLUMNS, afterId === null ? { count: 'exact' } : undefined);
    if (afterId !== null) {
      query = query.gt('property_id', afterId);
    }
    const { data, error, status, count } = await query.order('property_id').limit(limit);
    if (error) {
      throw fromDataError(error, status);
    }
    return { rows: data ?? [], count: count ?? null };
  },

  async upsertUserState(patch) {
    // The row is found by its user and its listing, so the user's id travels with it. It is
    // read from the session kept in the browser: no request.
    const { data, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) {
      throw fromAuthError(sessionError);
    }
    const userId = data.session?.user.id;
    if (!userId) {
      throw new ApiError('forbidden', 'There is no session to save the change with');
    }
    // One object, and in it only the field that changed: the server then updates that column
    // alone, and the other one of a row that exists keeps its value.
    const { error, status } = await supabase
      .from('user_listing_state')
      .upsert({ user_id: userId, ...patch }, { onConflict: 'user_id,property_id' });
    if (error) {
      throw fromDataError(error, status);
    }
  },

  pictureUrl(id, size) {
    if (!PICTURE_ID_PATTERN.test(id)) {
      return null;
    }
    return size === 'small'
      ? `${PICTURE_SERVER}/D_NQ_NP_${id}-V.webp`
      : `${PICTURE_SERVER}/D_NQ_NP_2X_${id}-O.webp`;
  },
};
