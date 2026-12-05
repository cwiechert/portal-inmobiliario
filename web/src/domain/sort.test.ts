import { describe, expect, it } from 'vitest';
import { DEFAULT_SORT, SORT_KEYS, sortListings } from './sort';
import { listing } from './testListing';

const dated = (id: string, listed_date: string, extra: Parameters<typeof listing>[3] = {}) =>
  listing(id, -33.4, -70.6, { listed_date, listed_date_source: 'published', ...extra });

const ids = (rows: readonly { id: string }[]) => rows.map((row) => row.id).join(' ');

describe('sortListings', () => {
  it('puts the newest first by default, and the undated last', () => {
    const rows = [
      dated('A', '2026-11-20'),
      listing('B', -33.4, -70.6), // no date
      dated('C', '2026-12-03'),
      dated('D', '2026-10-01'),
    ];
    expect(DEFAULT_SORT).toBe('listed_date.desc');
    expect(ids(sortListings(rows, DEFAULT_SORT))).toBe('C A D B');
  });

  it('keeps the undated last when the oldest come first', () => {
    const rows = [dated('A', '2026-11-20'), listing('B', -33.4, -70.6), dated('C', '2026-12-03')];
    expect(ids(sortListings(rows, 'listed_date.asc'))).toBe('A C B');
  });

  it('ignores a date whose source is unknown', () => {
    const rows = [
      listing('A', -33.4, -70.6, { listed_date: '2026-12-04', listed_date_source: 'unknown' }),
      dated('B', '2026-11-01'),
    ];
    expect(ids(sortListings(rows, 'listed_date.desc'))).toBe('B A');
  });

  it('sorts by price in both directions, without a price last', () => {
    const rows = [
      listing('A', -33.4, -70.6, { price_clp: 2_000_000 }),
      listing('B', -33.4, -70.6, { price_clp: null }),
      listing('C', -33.4, -70.6, { price_clp: 900_000 }),
    ];
    expect(ids(sortListings(rows, 'price_clp.asc'))).toBe('C A B');
    expect(ids(sortListings(rows, 'price_clp.desc'))).toBe('A C B');
  });

  it('sorts by price per m² and by area', () => {
    const rows = [
      listing('A', -33.4, -70.6, { price_clp_per_m2: 20_000, area_m2: 50 }),
      listing('B', -33.4, -70.6, { price_clp_per_m2: 12_000, area_m2: 120 }),
      listing('C', -33.4, -70.6, { price_clp_per_m2: null, area_m2: null }),
    ];
    expect(ids(sortListings(rows, 'price_clp_per_m2.asc'))).toBe('B A C');
    expect(ids(sortListings(rows, 'price_clp_per_m2.desc'))).toBe('A B C');
    expect(ids(sortListings(rows, 'area_m2.desc'))).toBe('B A C');
    expect(ids(sortListings(rows, 'area_m2.asc'))).toBe('A B C');
  });

  it('settles ties by id, in both directions', () => {
    const rows = [dated('B', '2026-12-01'), dated('C', '2026-12-01'), dated('A', '2026-12-01')];
    expect(ids(sortListings(rows, 'listed_date.desc'))).toBe('A B C');
    expect(ids(sortListings(rows, 'listed_date.asc'))).toBe('A B C');
  });

  it('returns a copy', () => {
    const rows = [dated('B', '2026-12-01'), dated('A', '2026-12-02')];
    const sorted = sortListings(rows, 'listed_date.asc');
    expect(sorted).not.toBe(rows);
    expect(ids(rows)).toBe('B A');
  });

  it('knows every key it offers', () => {
    const rows = [dated('A', '2026-12-01'), dated('B', '2026-12-02')];
    for (const key of SORT_KEYS) {
      expect(sortListings(rows, key)).toHaveLength(2);
    }
  });
});
