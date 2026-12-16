// The seam between the app and its backend. Components reach it through useApi(); the real
// implementation is supabaseApi.ts. Methods are added in the milestone that first needs them.
import type { Operation } from '@/data/schema';

export type Session = { userId: string; email: string };

/** One page of rows. `count` is the total number of rows, sent with the first page only. */
export type Page = { rows: unknown[]; count: number | null };

/**
 * Fetches up to `limit` rows ordered by id, starting after the id `afterId` (keyset paging; null
 * for the first page, which also brings the count).
 */
export type FetchPage = (afterId: string | null, limit: number) => Promise<Page>;

/** `small` is 320 px wide (a row, the popup, the card); `large` up to 1000 px (a gallery). */
export type PictureSize = 'small' | 'large';

/**
 * The id of a picture, as `776757-MLC81360217425_122024`. The same pattern as the pipeline's
 * PICTURE_ID_PATTERN (src/portal_inmobiliario/scraper.py), here for a whole id: an address is
 * built only from an id of this shape.
 */
export const PICTURE_ID_PATTERN = /^\d{5,7}-ML[A-Z]\d+_\d{6}$/;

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

/** What to tell the user about anything that was thrown (`en.errors` has a text per code). */
export function errorCodeOf(error: unknown): ApiErrorCode {
  return error instanceof ApiError ? error.code : 'unknown';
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
  /** The active listings of one operation: the rents, or the sales. */
  fetchActiveListingsPage(operation: Operation, ...page: Parameters<FetchPage>): Promise<Page>;
  /**
   * Listings by id, listed or not any more: the ones the user marked that are no longer active.
   * Only those of `operation`; null gives them all, whatever they are offered for.
   */
  fetchListingsByIds(ids: string[], operation: Operation | null): Promise<unknown[]>;
  /**
   * What the pipeline read on a listing's own page (the ids of its pictures and its
   * specifications), or null for a listing that has no such row.
   */
  fetchListingPage(id: string): Promise<unknown>;
  /** Every version of a listing with its price, oldest first. */
  fetchPriceHistory(id: string): Promise<unknown[]>;
  /** The user's own status and note per listing, ordered by listing id. */
  fetchUserStatePage: FetchPage;
  /** Writes one field of the user's state of a listing; the row is made if it is not there. */
  upsertUserState(patch: UserStatePatch): Promise<void>;
  /**
   * The address of a picture on the portal's picture server, by its id (a listing's `cover_id`):
   * the browser loads the picture from there, and nothing is asked of the backend. Null for an
   * id that is not a picture's. No other code builds such an address.
   */
  pictureUrl(id: string, size: PictureSize): string | null;
}
