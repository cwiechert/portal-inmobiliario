import { describe, expect, it } from 'vitest';
import { LISTING_COLUMNS, ListingRowSchema, parseRows, RATES_COLUMNS } from './schema';

// Shaped like a row of listings_v as PostgREST sends it: numeric columns arrive as JSON numbers,
// timestamps as naive ISO strings, dates as YYYY-MM-DD.
const row = {
  id: 'MLC1525161537',
  title: 'Departamento en arriendo',
  url: 'https://portalinmobiliario.com/MLC-1525161537',
  lat: -33.4172,
  lon: -70.5965,
  price: 45,
  currency: 'CLF',
  price_clp: 1866035,
  price_uf: 45,
  bedrooms: 2,
  bathrooms: 2,
  useful_area_m2: 70,
  total_area_m2: 78,
  area_m2: 70,
  price_clp_per_m2: 26658,
  price_uf_per_m2: 0.643,
  furnished: false,
  first_seen_at: '2026-11-30T08:12:03.123456',
  last_seen_at: '2026-12-04T08:12:03.123456',
  delisted_at: null,
  listed_date: '2026-11-20',
  listed_date_source: 'published',
  days_on_market: 14,
  min_days_on_market: 14,
  cover_path: 'MLC1525161537/00.webp',
  price_changed_at: null,
  prev_price: null,
  prev_currency: null,
  price_change_pct: null,
  drop_from_peak_pct: null,
  price_change_count: 0,
  common_expenses_clp: 166000,
  total_clp: 2032035,
  total_clp_per_m2: 29029,
};

describe('ListingRowSchema', () => {
  it('parses a row of listings_v', () => {
    expect(ListingRowSchema.parse(row)).toEqual(row);
  });

  it('parses an undated listing with no days on market', () => {
    const undated = {
      ...row,
      listed_date: null,
      listed_date_source: 'unknown',
      days_on_market: null,
    };
    expect(ListingRowSchema.safeParse(undated).success).toBe(true);
  });

  it('parses a listing without building fees: the total is the rent', () => {
    const rentOnly = {
      ...row,
      common_expenses_clp: null,
      total_clp: row.price_clp,
      total_clp_per_m2: row.price_clp_per_m2,
    };
    expect(ListingRowSchema.parse(rentOnly)).toEqual(rentOnly);
  });

  it('parses a listing without a price in pesos or an area: no total either', () => {
    const noRate = { ...row, price_clp: null, common_expenses_clp: null, total_clp: null };
    expect(ListingRowSchema.safeParse(noRate).success).toBe(true);
    expect(ListingRowSchema.safeParse({ ...row, total_clp_per_m2: null }).success).toBe(true);
  });

  it('rejects a row without the building fees or with fees that are not whole pesos', () => {
    // A row of the view as it was before migration 008.
    const { common_expenses_clp, total_clp, total_clp_per_m2, ...before008 } = row;
    expect(ListingRowSchema.safeParse(before008).success).toBe(false);
    expect(ListingRowSchema.safeParse({ ...row, common_expenses_clp: 166000.5 }).success).toBe(
      false,
    );
    expect(ListingRowSchema.safeParse({ ...row, total_clp: '2032035' }).success).toBe(false);
  });

  it('rejects a malformed row', () => {
    expect(ListingRowSchema.safeParse({ ...row, lat: '-33.4' }).success).toBe(false);
    expect(ListingRowSchema.safeParse({ ...row, currency: 'EUR' }).success).toBe(false);
    expect(ListingRowSchema.safeParse({ ...row, bedrooms: 2.5 }).success).toBe(false);
  });
});

describe('parseRows', () => {
  it('keeps the valid rows and counts the dropped ones', () => {
    const result = parseRows(ListingRowSchema, [row, { ...row, id: 7 }, null, row]);
    expect(result.rows).toHaveLength(2);
    expect(result.dropped).toBe(2);
  });
});

describe('column lists', () => {
  it('request exactly the schema fields', () => {
    expect(LISTING_COLUMNS.split(',')).toEqual(Object.keys(row));
    expect(RATES_COLUMNS).toBe(
      'now_cl,today_cl,uf_date,uf_clp,usd_date,usd_clp,tracking_start_date,last_sync_at',
    );
  });
});
