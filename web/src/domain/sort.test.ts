import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SORT,
  SORT_COLUMNS,
  SORT_KEYS,
  sortAfterClick,
  sortListings,
  sortParts,
} from './sort';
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
      listing('A', -33.4, -70.6, { total_clp: 2_000_000 }),
      listing('B', -33.4, -70.6, { price_clp: null, total_clp: null }),
      listing('C', -33.4, -70.6, { total_clp: 900_000 }),
    ];
    expect(ids(sortListings(rows, 'total_clp.asc'))).toBe('C A B');
    expect(ids(sortListings(rows, 'total_clp.desc'))).toBe('A C B');
  });

  it('takes the price to be the rent plus the building fees', () => {
    // A has the lower rent, and with its fees the higher price.
    const rows = [
      listing('A', -33.4, -70.6, {
        price_clp: 1_000_000,
        common_expenses_clp: 300_000,
        total_clp: 1_300_000,
      }),
      listing('B', -33.4, -70.6, { price_clp: 1_200_000, total_clp: 1_200_000 }),
    ];
    expect(ids(sortListings(rows, 'total_clp.asc'))).toBe('B A');
    expect(ids(sortListings(rows, 'total_clp.desc'))).toBe('A B');
  });

  it('sorts by price per m² and by area', () => {
    const rows = [
      listing('A', -33.4, -70.6, { total_clp_per_m2: 20_000, area_m2: 50 }),
      listing('B', -33.4, -70.6, { total_clp_per_m2: 12_000, area_m2: 120 }),
      listing('C', -33.4, -70.6, { total_clp_per_m2: null, area_m2: null }),
    ];
    expect(ids(sortListings(rows, 'total_clp_per_m2.asc'))).toBe('B A C');
    expect(ids(sortListings(rows, 'total_clp_per_m2.desc'))).toBe('A B C');
    expect(ids(sortListings(rows, 'area_m2.desc'))).toBe('B A C');
    expect(ids(sortListings(rows, 'area_m2.asc'))).toBe('A B C');
  });

  it('takes the price per m² on the rent plus the building fees too', () => {
    const rows = [
      listing('A', -33.4, -70.6, { price_clp_per_m2: 15_000, total_clp_per_m2: 19_000 }),
      listing('B', -33.4, -70.6, { price_clp_per_m2: 17_000, total_clp_per_m2: 17_000 }),
    ];
    expect(ids(sortListings(rows, 'total_clp_per_m2.asc'))).toBe('B A');
    expect(ids(sortListings(rows, 'total_clp_per_m2.desc'))).toBe('A B');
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

describe('sortParts', () => {
  it('splits a key into its column and its direction', () => {
    expect(sortParts('total_clp.asc')).toEqual({ column: 'total_clp', direction: 'asc' });
    expect(sortParts('total_clp_per_m2.desc')).toEqual({
      column: 'total_clp_per_m2',
      direction: 'desc',
    });
  });

  it('finds every key in a column that can be ordered by, twice each', () => {
    for (const column of SORT_COLUMNS) {
      const directions = SORT_KEYS.filter((key) => sortParts(key).column === column).map(
        (key) => sortParts(key).direction,
      );
      expect([...directions].sort()).toEqual(['asc', 'desc']);
    }
    expect(SORT_KEYS).toHaveLength(SORT_COLUMNS.length * 2);
  });
});

describe('sortAfterClick', () => {
  it('starts another column with its first key: cheapest, largest, newest first', () => {
    expect(sortAfterClick('listed_date.desc', 'total_clp')).toBe('total_clp.asc');
    expect(sortAfterClick('listed_date.desc', 'total_clp_per_m2')).toBe('total_clp_per_m2.asc');
    expect(sortAfterClick('listed_date.desc', 'area_m2')).toBe('area_m2.desc');
    expect(sortAfterClick('total_clp.asc', 'listed_date')).toBe('listed_date.desc');
  });

  it('starts with the first key whatever the direction of the order it leaves', () => {
    expect(sortAfterClick('total_clp.desc', 'area_m2')).toBe('area_m2.desc');
    expect(sortAfterClick('area_m2.asc', 'total_clp')).toBe('total_clp.asc');
  });

  it('turns the current column round, and back again', () => {
    expect(sortAfterClick('total_clp.asc', 'total_clp')).toBe('total_clp.desc');
    expect(sortAfterClick('total_clp.desc', 'total_clp')).toBe('total_clp.asc');
    expect(sortAfterClick('listed_date.desc', 'listed_date')).toBe('listed_date.asc');
    expect(sortAfterClick('area_m2.desc', 'area_m2')).toBe('area_m2.asc');
  });

  it('does not take the price for the price per m²', () => {
    // The two columns start with the same letters.
    expect(sortAfterClick('total_clp_per_m2.asc', 'total_clp')).toBe('total_clp.asc');
    expect(sortAfterClick('total_clp.asc', 'total_clp_per_m2')).toBe('total_clp_per_m2.asc');
  });

  it('always gives a key the results can be ordered by', () => {
    for (const current of SORT_KEYS) {
      for (const column of SORT_COLUMNS) {
        const next = sortAfterClick(current, column);
        expect(SORT_KEYS).toContain(next);
        expect(sortParts(next).column).toBe(column);
      }
    }
  });
});
