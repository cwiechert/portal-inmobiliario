import { describe, expect, it } from 'vitest';
import { ListingRowSchema, parseRows, RatesSchema, SearchAreaSchema } from '@/data/schema';
import { generateListings, MOCK_LISTING_COUNT, MOCK_RATES, MOCK_SEARCH_AREA } from './generate';

const rows = generateListings();

function locationKey(row: { lat: number; lon: number }) {
  return `${row.lat.toFixed(6)},${row.lon.toFixed(6)}`;
}

describe('mock data', () => {
  it('parses with the same schemas as real data', () => {
    expect(parseRows(ListingRowSchema, rows)).toMatchObject({ dropped: 0 });
    expect(RatesSchema.parse(MOCK_RATES)).toEqual(MOCK_RATES);
  });

  it('has a search area that contains every listing', () => {
    const area = SearchAreaSchema.parse(MOCK_SEARCH_AREA);
    for (const row of rows) {
      expect(row.lat > area.lat_min && row.lat < area.lat_max).toBe(true);
      expect(row.lon > area.lon_min && row.lon < area.lon_max).toBe(true);
    }
  });

  it('is the same on every run', () => {
    expect(generateListings()).toEqual(rows);
  });

  it('has the agreed size and unique ids', () => {
    expect(rows).toHaveLength(MOCK_LISTING_COUNT);
    expect(new Set(rows.map((row) => row.id)).size).toBe(MOCK_LISTING_COUNT);
  });

  it('includes buildings with 18 and 12 active listings', () => {
    const sizes = new Map<string, number>();
    for (const row of rows.filter((r) => r.delisted_at === null)) {
      sizes.set(locationKey(row), (sizes.get(locationKey(row)) ?? 0) + 1);
    }
    const counts = [...sizes.values()];
    expect(Math.max(...counts)).toBe(18);
    expect(counts).toContain(12);
  });

  it('covers the cases the app has to handle', () => {
    const count = (predicate: (row: (typeof rows)[number]) => boolean) =>
      rows.filter(predicate).length;
    expect(new Set(rows.map((row) => row.currency))).toEqual(new Set(['CLF', 'CLP', 'USD']));
    expect(count((row) => row.delisted_at !== null)).toBe(20);
    expect(count((row) => row.listed_date_source === 'unknown')).toBe(30);
    expect(count((row) => row.listed_date_source === 'first_seen')).toBeGreaterThan(0);
    expect(count((row) => row.price_change_count > 0)).toBe(40);
    expect(count((row) => row.bathrooms === null)).toBeGreaterThan(0);
    expect(count((row) => row.area_m2 === null)).toBeGreaterThan(0);
    expect(count((row) => row.cover_path === null)).toBeGreaterThan(0);
    expect(count((row) => row.bedrooms === 140)).toBe(1);
    expect(count((row) => row.useful_area_m2 === 19_356)).toBe(1);
    expect(count((row) => row.currency === 'CLF' && row.price === 18_850)).toBe(1);
  });

  it('keeps every special case among the active listings', () => {
    const active = rows.filter((row) => row.delisted_at === null);
    expect(active.filter((row) => row.listed_date_source === 'unknown')).toHaveLength(30);
    expect(active.filter((row) => row.price_change_count > 0)).toHaveLength(40);
  });

  it('never dates an event after the last sync', () => {
    const lastSync = MOCK_RATES.last_sync_at ?? '';
    for (const row of rows) {
      for (const value of [row.delisted_at, row.last_seen_at, row.price_changed_at]) {
        if (value !== null) expect(value <= lastSync).toBe(true);
      }
      expect(row.first_seen_at <= (row.last_seen_at ?? lastSync)).toBe(true);
      if (row.delisted_at !== null) expect(row.first_seen_at < row.delisted_at).toBe(true);
    }
  });

  it('keeps unknown dates without days on market', () => {
    for (const row of rows.filter((r) => r.listed_date_source === 'unknown')) {
      expect(row.listed_date).toBeNull();
      expect(row.days_on_market).toBeNull();
      expect(row.first_seen_at.startsWith(MOCK_RATES.tracking_start_date ?? '')).toBe(true);
    }
  });

  it('gives about nine listings in ten building fees, in thousands, of 8% to 25% of the rent', () => {
    const withFee = rows.filter((row) => row.common_expenses_clp !== null);
    const share = withFee.length / rows.length;
    expect(share).toBeGreaterThan(0.87);
    expect(share).toBeLessThan(0.93);
    for (const row of withFee) {
      const fee = row.common_expenses_clp ?? 0;
      const rent = row.price_clp ?? 0;
      expect(fee % 1000).toBe(0);
      expect(fee).toBeGreaterThanOrEqual(rent * 0.08);
      expect(fee).toBeLessThanOrEqual(rent * 0.25);
    }
  });

  it('adds the fees to the rent the way listings_v does', () => {
    // The view divides before it rounds, so for the price per m² the rent is taken with its
    // decimals. The total is the rounded rent plus the fee, to the peso: the rent and the fee
    // shown under a price must add up to it.
    const rate = { CLP: 1, CLF: MOCK_RATES.uf_clp ?? 0, USD: MOCK_RATES.usd_clp ?? 0 };
    for (const row of rows) {
      const rent = (row.price ?? 0) * rate[row.currency ?? 'CLP'];
      const total = rent + (row.common_expenses_clp ?? 0);
      expect(row.price_clp).toBe(Math.round(rent));
      expect(row.total_clp).toBe((row.price_clp ?? 0) + (row.common_expenses_clp ?? 0));
      expect(row.total_clp_per_m2).toBe(
        row.area_m2 === null ? null : Math.round(total / row.area_m2),
      );
    }
  });

  it('leaves the total of a listing without fees at its rent', () => {
    const rentOnly = rows.filter((row) => row.common_expenses_clp === null);
    expect(rentOnly.length).toBeGreaterThan(0);
    for (const row of rentOnly) {
      expect(row.total_clp).toBe(row.price_clp);
      expect(row.total_clp_per_m2).toBe(row.price_clp_per_m2);
    }
  });

  it('draws the fees from numbers of their own: the listings the specs know are as before', () => {
    // What the end-to-end specs read of these two listings. The fields from before the fees
    // (place, rent, area) must stay as they were when anything is added to the generator.
    expect(rows[60]).toMatchObject({
      id: 'MOCK000061',
      lat: -33.404826,
      lon: -70.564239,
      price: 940_000,
      currency: 'CLP',
      area_m2: 46,
      price_clp_per_m2: 20_435,
      common_expenses_clp: 173_000,
      total_clp: 1_113_000,
      total_clp_per_m2: 24_196,
    });
    expect(rows[6]).toMatchObject({
      id: 'MOCK000007',
      lat: -33.425876,
      lon: -70.614559,
      price: 730_000,
      currency: 'CLP',
      area_m2: 45,
      common_expenses_clp: null,
      total_clp: 730_000,
      total_clp_per_m2: 16_222,
    });
  });

  it('has a listing that dropped and then rose', () => {
    const rose = rows.filter(
      (row) =>
        row.price_change_count >= 2 &&
        (row.price_change_pct ?? 0) > 0 &&
        (row.drop_from_peak_pct ?? 0) < 0,
    );
    expect(rose.length).toBeGreaterThan(0);
  });
});
