// A complete listing row for unit tests; pass only the fields a test cares about.
import type { ListingRow } from '@/data/schema';

export function listing(
  id: string,
  lat: number,
  lon: number,
  extra: Partial<ListingRow> = {},
): ListingRow {
  return {
    id,
    title: id,
    url: null,
    lat,
    lon,
    price: 1_000_000,
    currency: 'CLP',
    price_clp: 1_000_000,
    price_uf: 24.12,
    bedrooms: 2,
    bathrooms: 2,
    useful_area_m2: 60,
    total_area_m2: 65,
    area_m2: 60,
    price_clp_per_m2: 16_667,
    price_uf_per_m2: 0.4,
    furnished: false,
    first_seen_at: '2026-11-30T08:12:03',
    last_seen_at: '2026-12-04T08:12:03',
    delisted_at: null,
    listed_date: null,
    listed_date_source: 'unknown',
    days_on_market: null,
    min_days_on_market: 4,
    cover_id: null,
    page_read_at: null,
    price_changed_at: null,
    prev_price: null,
    prev_currency: null,
    price_change_pct: null,
    drop_from_peak_pct: null,
    price_change_count: 0,
    // No building fees: the total is the rent alone.
    common_expenses_clp: null,
    total_clp: 1_000_000,
    total_clp_per_m2: 16_667,
    ...extra,
  };
}
