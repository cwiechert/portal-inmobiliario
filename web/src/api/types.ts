// The seam between the app and its backend. Components reach it through useApi(); the real
// implementation is supabaseApi.ts. Methods are added in the milestone that first needs them.

export type Session = { userId: string; email: string };

/** One page of rows. `count` is the total number of rows, sent with the first page only. */
export type Page = { rows: unknown[]; count: number | null };

/**
 * Fetches up to `limit` rows ordered by id, starting after the id `afterId` (keyset paging; null
 * for the first page, which also brings the count).
 */
export type FetchPage = (afterId: string | null, limit: number) => Promise<Page>;

export type SignedUrl = { path: string; url: string | null };

/**
 * One change to what the user made of a listing: its status or its note, never both. Only the
 * field named is written, so a status and a note saved one after the other keep each other.
 */
export type UserStatePatch =
  | { property_id: string; status: 'favorite' | 'discarded' | null }
  | { property_id: string; note: string | null };

export type ApiErrorCode =
  | 'invalid_credentials'
  | 'rate_limited'
  | 'network'
  | 'forbidden'
  | 'unknown';

export class ApiError extends Error {
  readonly code: ApiErrorCode;

  constructor(code: ApiErrorCode, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

export interface Api {
  getSession(): Promise<Session | null>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  /** Calls back on every sign-in, sign-out and token refresh. Returns the unsubscribe function. */
  onAuthChange(callback: (session: Session | null) => void): () => void;
  fetchRates(): Promise<unknown>;
  /** The area the pipeline searched in its last run, or null before the first recorded run. */
  fetchSearchArea(): Promise<unknown>;
  fetchActiveListingsPage: FetchPage;
  /** Listings by id, listed or not any more: the ones the user marked that are no longer active. */
  fetchListingsByIds(ids: string[]): Promise<unknown[]>;
  /** The user's own status and note per listing, ordered by listing id. */
  fetchUserStatePage: FetchPage;
  /** Writes one field of the user's state of a listing; the row is made if it is not there. */
  upsertUserState(patch: UserStatePatch): Promise<void>;
  /** Signs storage paths; `url` is null for a path that could not be signed. */
  signCoverUrls(paths: string[], expiresInSeconds: number): Promise<SignedUrl[]>;
}
