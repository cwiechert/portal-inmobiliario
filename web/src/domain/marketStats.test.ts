import { describe, expect, it } from 'vitest';
import type { ListingRow } from '@/data/schema';
import { NO_FILTERS } from './filters';
import {
  daysOnMarket,
  priceCuts,
  segmentColumns,
  segmentFilters,
  segmentTable,
  spreadOf,
} from './marketStats';
import { listing } from './testListing';

const row = (id: string, extra: Partial<ListingRow> = {}) => listing(id, -33.4, -70.55, extra);

describe('spreadOf', () => {
  it('gives the median and the half around it, as percentile_cont does in SQL', () => {
    const rows = [1_000_000, 4_000_000, 2_000_000, 3_000_000].map((total_clp, index) =>
      row(`A${index}`, { total_clp }),
    );
    expect(spreadOf(rows, 'price', 'rent', 10)).toMatchObject({
      count: 4,
      median: 2_500_000,
      low: 1_750_000,
      high: 3_250_000,
    });
  });

  it('counts every listing with the figure in the bars, the extreme ones at the ends', () => {
    const areas = [...Array.from({ length: 200 }, (_, index) => 50 + index / 4), 900];
    const spread = spreadOf(
      areas.map((area_m2, index) => row(`A${index}`, { area_m2 })),
      'area',
      'rent',
      10,
    );
    expect(spread?.domain).toEqual({ min: 50, max: 100, step: 5 });
    expect(spread?.bars.reduce((sum, count) => sum + count, 0)).toBe(201);
    expect(spread?.bars.at(-1)).toBe(21);
  });

  it('reads a sale in UF, and leaves out the listings without the figure', () => {
    const sale = (id: string, price_uf: number | null) => row(id, { operation: 'sale', price_uf });
    const rows = [sale('A', 8_000), sale('B', 10_000), sale('C', null)];
    expect(spreadOf(rows, 'price', 'sale', 10)).toMatchObject({ count: 2, median: 9_000 });
  });

  it('is null when no listing has the figure', () => {
    expect(spreadOf([], 'price', 'rent', 10)).toBeNull();
    expect(spreadOf([row('A', { area_m2: null })], 'area', 'rent', 10)).toBeNull();
  });
});

describe('daysOnMarket', () => {
  it('is of the listings with a known date', () => {
    const dated = (id: string, days_on_market: number) =>
      row(id, { listed_date_source: 'published', days_on_market });
    expect(daysOnMarket([dated('A', 10), dated('B', 30), row('C')])).toEqual({
      count: 2,
      median: 20,
    });
    expect(daysOnMarket([row('C')])).toEqual({ count: 0, median: null });
  });
});

describe('priceCuts', () => {
  it('counts the listings below their highest price', () => {
    const cut = (id: string, drop_from_peak_pct: number | null) => row(id, { drop_from_peak_pct });
    expect(
      priceCuts([cut('A', -4), cut('B', -10), cut('C', 0), cut('D', null), cut('E', -0.4)]),
    ).toEqual({
      count: 2,
      median: 7,
    });
  });
});

describe('segmentColumns', () => {
  it('compares furnishing for the rents, and the types for the sales', () => {
    expect(segmentColumns('rent', 'house')).toEqual(['unfurnished', 'furnished', 'all']);
    expect(segmentColumns('sale', null)).toEqual(['apartment', 'house', 'all']);
    expect(segmentColumns('sale', 'house')).toEqual(['house']);
  });
});

describe('segmentFilters', () => {
  it('lets go of the bedrooms and the furnishing alone', () => {
    const filters = { ...NO_FILTERS, beds: [2] as const, furn: 'yes' as const, amin: 50 };
    expect(segmentFilters(filters)).toEqual({ ...NO_FILTERS, amin: 50 });
  });
});

describe('segmentTable', () => {
  const rows = [
    row('A', { bedrooms: 1, total_clp: 800_000, total_clp_per_m2: 20_000 }),
    row('B', { bedrooms: 1, total_clp: 1_000_000, total_clp_per_m2: 30_000, furnished: true }),
    row('C', { bedrooms: 5, total_clp: 4_000_000, total_clp_per_m2: null }),
    row('D', { bedrooms: 7, total_clp: 6_000_000, total_clp_per_m2: 12_000 }),
    row('E', { bedrooms: null, furnished: null }),
  ];

  it('has a row per number of bedrooms, the last one for five or more', () => {
    const table = segmentTable(rows, 'price', ['unfurnished', 'furnished', 'all']);
    expect(table).toHaveLength(5);
    expect(table[0]).toEqual([
      { count: 1, median: 800_000 },
      { count: 1, median: 1_000_000 },
      { count: 2, median: 900_000 },
    ]);
    expect(table[1]).toEqual(Array.from({ length: 3 }, () => ({ count: 0, median: null })));
    expect(table[4]?.[2]).toEqual({ count: 2, median: 5_000_000 });
  });

  it('counts only the listings that have the figure', () => {
    expect(segmentTable(rows, 'ppm2', ['all'])[4]).toEqual([{ count: 1, median: 12_000 }]);
  });
});
