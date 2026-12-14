import { describe, expect, it } from 'vitest';
import { median } from '@/lib/stats';
import {
  boundsOf,
  groupByLocation,
  locationKey,
  toHighlightCollection,
  toLocationCollection,
} from './locations';
import { type Marks, NO_MARKS } from './marks';
import { listing } from './testListing';

/** The limits between the five colours, in pesos per m². */
const SCALE = [15_000, 20_000, 25_000, 30_000];

const label = (price: number, isLowest: boolean) => `${isLowest ? 'from ' : ''}${price}`;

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
  it('builds one point per group with its count, its label and the colour of its median price per m²', () => {
    const rows = [
      listing('A', -33.41, -70.56, { total_clp_per_m2: 10_000, total_clp: 900_000 }),
      listing('B', -33.41, -70.56, { total_clp_per_m2: 20_000, total_clp: 1_200_000 }),
      listing('C', -33.41, -70.56, { total_clp_per_m2: 90_000, total_clp: 700_000 }),
    ];
    const byId = new Map(rows.map((row) => [row.id, row]));

    const { features } = toLocationCollection(groupByLocation(rows), byId, label, NO_MARKS, SCALE);

    expect(features).toEqual([
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [-70.56, -33.41] },
        properties: { key: '-33.410000,-70.560000', count: 3, heat: 2, label: 'from 700000' },
      },
    ]);
  });

  it('labels a group with its lowest rent plus building fees', () => {
    // A has the lower rent, and with its fees the higher price.
    const rows = [
      listing('A', -33.41, -70.56, {
        price_clp: 700_000,
        common_expenses_clp: 150_000,
        total_clp: 850_000,
      }),
      listing('B', -33.41, -70.56, { price_clp: 800_000, total_clp: 800_000 }),
    ];
    const byId = new Map(rows.map((row) => [row.id, row]));

    const [feature] = toLocationCollection(
      groupByLocation(rows),
      byId,
      label,
      NO_MARKS,
      SCALE,
    ).features;

    expect(feature?.properties.label).toBe('from 800000');
  });

  it('labels a listing that stands alone with its price, and a project with its lowest one', () => {
    const rows = [
      listing('A', -33.41, -70.56, { total_clp: 900_000 }),
      listing('B', -33.42, -70.57, { total_clp: 800_000, is_project: true }),
    ];
    const byId = new Map(rows.map((row) => [row.id, row]));

    const { features } = toLocationCollection(groupByLocation(rows), byId, label, NO_MARKS, SCALE);

    expect(features.map((feature) => feature.properties.label)).toEqual(['900000', 'from 800000']);
  });

  it('leaves out the properties that have no value', () => {
    const rows = [
      listing('A', -33.41, -70.56, { total_clp_per_m2: null, total_clp: null }),
      listing('B', -33.41, -70.56, { total_clp_per_m2: null, total_clp: null }),
    ];
    const byId = new Map(rows.map((row) => [row.id, row]));

    const [feature] = toLocationCollection(
      groupByLocation(rows),
      byId,
      label,
      NO_MARKS,
      SCALE,
    ).features;

    expect(feature?.properties).toEqual({ key: '-33.410000,-70.560000', count: 2 });
  });

  it('marks the group that holds a favourite, and the one the portal lists no more', () => {
    const gone = '2026-12-03T08:12:03';
    const rows = [
      listing('A', -33.41, -70.56),
      listing('B', -33.41, -70.56, { delisted_at: gone }),
      listing('C', -33.42, -70.57, { delisted_at: gone }),
      listing('D', -33.43, -70.58),
    ];
    const byId = new Map(rows.map((row) => [row.id, row]));
    const marks: Marks = new Map([
      ['B', { status: 'favorite', note: null }],
      ['D', { status: 'discarded', note: 'Too dark' }],
    ]);

    const { features } = toLocationCollection(groupByLocation(rows), byId, label, marks, SCALE);
    const marked = features.map(({ properties }) => [
      properties.fav,
      properties.muted,
      properties.heat,
    ]);

    // A favourite among two; no listing left, so no colour; a discarded one with a note is
    // neither.
    expect(marked).toEqual([
      [true, undefined, 2],
      [undefined, true, undefined],
      [undefined, undefined, 2],
    ]);
  });

  it('ignores members without a value when others have one', () => {
    const rows = [
      listing('A', -33.41, -70.56, { total_clp_per_m2: null, total_clp: null }),
      listing('B', -33.41, -70.56, { total_clp_per_m2: 26_000, total_clp: 800_000 }),
    ];
    const byId = new Map(rows.map((row) => [row.id, row]));

    const [feature] = toLocationCollection(
      groupByLocation(rows),
      byId,
      label,
      NO_MARKS,
      SCALE,
    ).features;

    expect(feature?.properties).toMatchObject({ count: 2, heat: 4, label: 'from 800000' });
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

describe('toHighlightCollection', () => {
  const rows = [
    listing('A', -33.4, -70.6),
    listing('B', -33.41, -70.56, { total_clp_per_m2: 40_000 }),
    listing('C', -33.41, -70.56, { total_clp_per_m2: 40_000 }),
  ];
  const { features: markers } = toLocationCollection(
    groupByLocation(rows),
    new Map(rows.map((row) => [row.id, row])),
    () => 'a price',
    NO_MARKS,
    SCALE,
  );
  const featureByKey = new Map(markers.map((marker) => [marker.properties.key, marker]));
  const single = '-33.400000,-70.600000';
  const building = '-33.410000,-70.560000';

  it('is empty when nothing is hovered or selected', () => {
    expect(toHighlightCollection(featureByKey, null, null).features).toEqual([]);
  });

  it('draws the selected location after the hovered one', () => {
    const { features } = toHighlightCollection(featureByKey, single, building);
    expect(features.map((feature) => feature.properties)).toEqual([
      { key: single, count: 1, label: 'a price', heat: 2, state: 'hover' },
      { key: building, count: 2, label: 'a price', heat: 5, state: 'selected' },
    ]);
    expect(features[1]?.geometry.coordinates).toEqual([-70.56, -33.41]);
  });

  it('draws a location that is both hovered and selected once, as selected', () => {
    const { features } = toHighlightCollection(featureByKey, building, building);
    expect(features.map((feature) => feature.properties.state)).toEqual(['selected']);
  });

  it('skips a key that is not among the locations', () => {
    expect(toHighlightCollection(featureByKey, 'gone', 'also-gone').features).toEqual([]);
  });
});
