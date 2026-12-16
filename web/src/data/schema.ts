// Data contracts: the columns the app reads from the views, with their SQL names.
// The column lists sent to the server are derived from these schemas, so a field added here is
// requested automatically. A view change needs a migration first (see sql/README.md).
import { z } from 'zod';

export const CurrencySchema = z.enum(['CLF', 'CLP', 'USD']);
export type Currency = z.infer<typeof CurrencySchema>;

export const OperationSchema = z.enum(['rent', 'sale']);
/** What a listing is offered for. It is also the mode of the app: rents and sales never mix. */
export type Operation = z.infer<typeof OperationSchema>;
export const PropertyTypeSchema = z.enum(['apartment', 'house']);

export const ListedDateSourceSchema = z.enum(['published', 'first_seen', 'unknown']);

export const ListingRowSchema = z.object({
  id: z.string(),
  // The kind of the listing.
  operation: OperationSchema,
  property_type: PropertyTypeSchema,
  // True when its card gives ranges ("1 a 2 baños"): it stands for several homes, and its price
  // is the one of the cheapest.
  is_project: z.boolean(),
  title: z.string().nullable(),
  url: z.string().nullable(),
  lat: z.number(),
  lon: z.number(),
  price: z.number().nullable(),
  currency: CurrencySchema.nullable(),
  price_clp: z.number().nullable(),
  price_uf: z.number().nullable(),
  bedrooms: z.number().int().nullable(),
  bathrooms: z.number().int().nullable(),
  useful_area_m2: z.number().nullable(),
  total_area_m2: z.number().nullable(),
  area_m2: z.number().nullable(),
  price_clp_per_m2: z.number().nullable(),
  price_uf_per_m2: z.number().nullable(),
  furnished: z.boolean().nullable(),
  first_seen_at: z.string(),
  last_seen_at: z.string().nullable(),
  delisted_at: z.string().nullable(),
  listed_date: z.string().nullable(),
  listed_date_source: ListedDateSourceSchema,
  days_on_market: z.number().int().nullable(),
  min_days_on_market: z.number().int(),
  // The id of the cover on the portal's picture server (`Api.pictureUrl` gives its address), and
  // when the listing's own page was read: null for a page that was never read.
  cover_id: z.string().nullable(),
  page_read_at: z.string().nullable(),
  price_changed_at: z.string().nullable(),
  prev_price: z.number().nullable(),
  prev_currency: CurrencySchema.nullable(),
  price_change_pct: z.number().nullable(),
  drop_from_peak_pct: z.number().nullable(),
  price_change_count: z.number().int(),
  // The building fees ("gastos comunes") the listing's page states, when the view believes them
  // (2% to 50% of the rent); the rent plus that fee, or the rent alone; and that total per m².
  common_expenses_clp: z.number().int().nullable(),
  total_clp: z.number().nullable(),
  total_clp_per_m2: z.number().nullable(),
});
export type ListingRow = z.infer<typeof ListingRowSchema>;
export const LISTING_COLUMNS = Object.keys(ListingRowSchema.shape).join(',');

/**
 * What the app reads of a row of property_pages, the table of what the pipeline found on a
 * listing's own page: the ids of its pictures in the page's order, and its specifications as
 * `[name, text]` pairs in the page's order (`["Superficie total", "425 m²"]`), in the words of
 * whoever published it. `specs` is null in a row whose page was never read.
 */
export const ListingPageSchema = z.object({
  property_id: z.string(),
  picture_ids: z.array(z.string()),
  specs: z.array(z.tuple([z.string(), z.string()])).nullable(),
});
export type ListingPage = z.infer<typeof ListingPageSchema>;
export const LISTING_PAGE_COLUMNS = Object.keys(ListingPageSchema.shape).join(',');

/**
 * A version of a listing in price_history_v: what it was published at from that moment on, and
 * that price in pesos and in UF at the rates of today. The view has one for every change of the
 * listing, whatever it was that changed.
 */
export const PriceVersionSchema = z.object({
  version: z.string(),
  price: z.number().nullable(),
  currency: CurrencySchema.nullable(),
  price_clp: z.number().nullable(),
  price_uf: z.number().nullable(),
});
export type PriceVersion = z.infer<typeof PriceVersionSchema>;
export const PRICE_VERSION_COLUMNS = Object.keys(PriceVersionSchema.shape).join(',');

export const RatesSchema = z.object({
  now_cl: z.string(),
  today_cl: z.string(),
  uf_date: z.string().nullable(),
  uf_clp: z.number().nullable(),
  usd_date: z.string().nullable(),
  usd_clp: z.number().nullable(),
  tracking_start_date: z.string().nullable(),
  last_sync_at: z.string().nullable(),
});
export type Rates = z.infer<typeof RatesSchema>;
export const RATES_COLUMNS = Object.keys(RatesSchema.shape).join(',');

/** What the signed-in user made of a listing; the two are never both set. */
export const UserStatusSchema = z.enum(['favorite', 'discarded']);
export type UserStatus = z.infer<typeof UserStatusSchema>;

/**
 * One row of user_listing_state: the user's status and note for a listing. The row stays when
 * both are cleared (the app may not delete), so "no mark" is also a row with two nulls.
 */
export const UserListingStateSchema = z.object({
  property_id: z.string(),
  status: UserStatusSchema.nullable(),
  note: z.string().nullable(),
});
export type UserListingState = z.infer<typeof UserListingStateSchema>;
export const USER_STATE_COLUMNS = Object.keys(UserListingStateSchema.shape).join(',');

/** One row of search_runs: when the pipeline ran and the rectangle it searched. */
export const SearchAreaSchema = z.object({
  run_at: z.string(),
  lat_min: z.number(),
  lat_max: z.number(),
  lon_min: z.number(),
  lon_max: z.number(),
});
export type SearchArea = z.infer<typeof SearchAreaSchema>;
export const SEARCH_AREA_COLUMNS = Object.keys(SearchAreaSchema.shape).join(',');

/** Parses rows one by one. Invalid rows are dropped and counted, so one bad row hides nothing else. */
export function parseRows<T>(
  schema: z.ZodType<T>,
  rows: unknown[],
): { rows: T[]; dropped: number } {
  const parsed: T[] = [];
  for (const row of rows) {
    const result = schema.safeParse(row);
    if (result.success) {
      parsed.push(result.data);
    }
  }
  return { rows: parsed, dropped: rows.length - parsed.length };
}
