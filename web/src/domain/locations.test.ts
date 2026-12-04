import { describe, expect, it } from 'vitest';
import type { ListingRow } from '@/data/schema';
import { median } from '@/lib/stats';
import { boundsOf, groupByLocation, locationKey, toLocationCollection } from './locations';

function listing(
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
    cover_path: null,
    price_changed_at: null,
    prev_price: null,
    prev_currency: null,
    price_change_pct: null,
    drop_from_peak_pct: null,
    price_change_count: 0,
    ...extra,
  };
}

const label = (lowest: number, count: number) => `${count}x${lowest}`;

describe('median', () => {
  it('handles odd, even and empty lists', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe('locationKey', () => {
  it('is stable to six decimals', () => {
    expect(locationKey(-33.4172, -70.5965)).toBe('-33.417200,-70.596500');
    expect(locationKey(-33.41720049, -70.59650049)).toBe('-33.417200,-70.596500');
    expect(locationKey(-33.417201, -70.5965)).not.toBe(locationKey(-33.4172, -70.5965));
  });
});

describe('groupByLocation', () => {
  it('puts 18 listings of one building in one group, in input order', () => {
    const building = Array.from({ length: 18 }, (_, i) => listing(`B${i}`, -33.41, -70.56));
    const groups = groupByLocation([listing('A', -33.4, -70.6), ...building]);

    expect(groups).toHaveLength(2);
    expect(groups[0]).toEqual({ key: '-33.400000,-70.600000', lat: -33.4, lon: -70.6, ids: ['A'] });
    expect(groups[1]?.ids).toEqual(building.map((row) => row.id));
  });

  it('returns nothing for no listings', () => {
    expect(groupByLocation([])).toEqual([]);
  });
});

describe('toLocationCollection', () => {
  it('builds one point per group with count, median price per m² and label', () => {
    const rows = [
      listing('A', -33.41, -70.56, { price_uf_per_m2: 0.3, price_clp: 900_000 }),
      listing('B', -33.41, -70.56, { price_uf_per_m2: 0.5, price_clp: 1_200_000 }),
      listing('C', -33.41, -70.56, { price_uf_per_m2: 0.7, price_clp: 700_000 }),
    ];
    const byId = new Map(rows.map((row) => [row.id, row]));

    const { features } = toLocationCollection(groupByLocation(rows), byId, label);

    expect(features).toEqual([
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [-70.56, -33.41] },
        properties: { key: '-33.410000,-70.560000', count: 3, ppm2: 0.5, label: '3x700000' },
      },
    ]);
  });

  it('leaves out the properties that have no value', () => {
    const rows = [
      listing('A', -33.41, -70.56, { price_uf_per_m2: null, price_clp: null }),
      listing('B', -33.41, -70.56, { price_uf_per_m2: null, price_clp: null }),
    ];
    const byId = new Map(rows.map((row) => [row.id, row]));

    const [feature] = toLocationCollection(groupByLocation(rows), byId, label).features;

    expect(feature?.properties).toEqual({ key: '-33.410000,-70.560000', count: 2 });
  });

  it('ignores members without a value when others have one', () => {
    const rows = [
      listing('A', -33.41, -70.56, { price_uf_per_m2: null, price_clp: null }),
      listing('B', -33.41, -70.56, { price_uf_per_m2: 0.6, price_clp: 800_000 }),
    ];
    const byId = new Map(rows.map((row) => [row.id, row]));

    const [feature] = toLocationCollection(groupByLocation(rows), byId, label).features;

    expect(feature?.properties).toMatchObject({ count: 2, ppm2: 0.6, label: '2x800000' });
  });
});

describe('boundsOf', () => {
  it('is the box around every group, west-south first', () => {
    const groups = groupByLocation([
      listing('A', -33.4, -70.6),
      listing('B', -33.45, -70.5),
      listing('C', -33.35, -70.55),
    ]);
    expect(boundsOf(groups)).toEqual([
      [-70.6, -33.45],
      [-70.5, -33.35],
    ]);
  });

  it('is null without groups', () => {
    expect(boundsOf([])).toBeNull();
  });
});
