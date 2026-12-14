import { describe, expect, it } from 'vitest';
import { isOutlier, qualityFlags } from './quality';
import { listing } from './testListing';

const row = (extra: Parameters<typeof listing>[3]) => listing('A', -33.4, -70.6, extra);

describe('qualityFlags', () => {
  it('raises nothing for a normal listing', () => {
    expect(qualityFlags(row({}))).toEqual([]);
    expect(isOutlier(row({}))).toBe(false);
  });

  it('flags each figure that cannot be right', () => {
    expect(qualityFlags(row({ bedrooms: 140 }))).toEqual(['bedrooms']);
    expect(qualityFlags(row({ bathrooms: 11 }))).toEqual(['bathrooms']);
    expect(qualityFlags(row({ area_m2: 19_356 }))).toEqual(['area_large']);
    expect(qualityFlags(row({ area_m2: 12 }))).toEqual(['area_small']);
    expect(qualityFlags(row({ price_uf: 18_850 }))).toEqual(['price_high']);
    expect(qualityFlags(row({ price_uf_per_m2: 0.01 }))).toEqual(['ppm2_low']);
    expect(qualityFlags(row({ price_uf_per_m2: 3.4 }))).toEqual(['ppm2_high']);
  });

  it('judges the rooms and the area of a sale, and not its price: it has no limits yet', () => {
    // A house for UF 20.900: a thousand times the limits of a rent.
    const sale = { operation: 'sale', price_uf: 20_900, price_uf_per_m2: 100 } as const;
    expect(qualityFlags(row(sale))).toEqual([]);
    expect(qualityFlags(row({ ...sale, price_uf_per_m2: 0.01 }))).toEqual([]);
    expect(qualityFlags(row({ ...sale, area_m2: 5200, bedrooms: 12 }))).toEqual([
      'bedrooms',
      'area_large',
    ]);
  });

  it('keeps the values at the limits', () => {
    const limits = row({
      bedrooms: 10,
      bathrooms: 10,
      area_m2: 2000,
      price_uf: 1000,
      price_uf_per_m2: 3,
    });
    expect(qualityFlags(limits)).toEqual([]);
    expect(qualityFlags(row({ area_m2: 15, price_uf_per_m2: 0.05 }))).toEqual([]);
  });

  it('lists every reason of one listing', () => {
    const tiny = row({ area_m2: 9, price_uf_per_m2: 4.2 });
    expect(qualityFlags(tiny)).toEqual(['area_small', 'ppm2_high']);
    expect(isOutlier(tiny)).toBe(true);
  });

  it('does not flag what the listing does not say', () => {
    const blank = row({
      bedrooms: null,
      bathrooms: null,
      area_m2: null,
      price_uf: null,
      price_uf_per_m2: null,
    });
    expect(qualityFlags(blank)).toEqual([]);
  });
});
