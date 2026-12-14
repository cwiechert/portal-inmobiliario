import { describe, expect, it } from 'vitest';
import { heatLevel, heatScale } from './colorScale';
import { listing } from './testListing';

const at = (id: string, perM2: number | null, extra = {}) =>
  listing(id, -33.4, -70.6, { total_clp_per_m2: perM2, ...extra });

describe('heatScale', () => {
  it('splits the listings in five parts of the same size', () => {
    const rows = Array.from({ length: 101 }, (_, i) => at(`A${i}`, i * 100));
    const scale = heatScale(rows, null);
    expect(scale).toEqual([2000, 4000, 6000, 8000]);

    const sizes = [0, 0, 0, 0, 0];
    for (const row of rows) {
      const level = heatLevel(row.total_clp_per_m2, scale);
      sizes[(level ?? 0) - 1] = (sizes[(level ?? 0) - 1] ?? 0) + 1;
    }
    expect(sizes).toEqual([21, 20, 20, 20, 20]);
  });

  it('is measured on the listed ones that are no outliers', () => {
    const rows = [
      at('A', 10_000),
      at('B', 10_000),
      at('gone', 90_000, { delisted_at: '2026-12-03T08:12:03' }),
      at('outlier', 90_000, { bedrooms: 140 }),
      at('unknown', null),
    ];
    expect(heatScale(rows, null)).toEqual([10_000, 10_000, 10_000, 10_000]);
  });

  it('compares a listing with those of the type chosen', () => {
    const rows = [at('A', 30_000), at('B', 10_000, { property_type: 'house' })];
    expect(heatScale(rows, 'house')).toEqual([10_000, 10_000, 10_000, 10_000]);
    expect(heatScale(rows, null)?.[3]).toBeGreaterThan(10_000);
  });

  it('is null with nothing to measure', () => {
    expect(heatScale([], null)).toBeNull();
    expect(heatScale([at('A', null)], null)).toBeNull();
  });
});

describe('heatLevel', () => {
  const scale = [10, 20, 30, 40];

  it('goes from the cheapest m² (1) to the dearest (5); a limit belongs to the step below it', () => {
    expect([1, 10, 11, 20, 25, 31, 41, 900].map((value) => heatLevel(value, scale))).toEqual([
      1, 1, 2, 2, 3, 4, 5, 5,
    ]);
  });

  it('is null without a price or without a scale', () => {
    expect(heatLevel(null, scale)).toBeNull();
    expect(heatLevel(10, null)).toBeNull();
  });
});
