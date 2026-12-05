import { describe, expect, it } from 'vitest';
import { median, percentile } from './stats';

describe('percentile', () => {
  it('is null for an empty list', () => {
    expect(percentile([], 0.5)).toBeNull();
  });

  it('returns the ends for 0 and 1, whatever the input order', () => {
    expect(percentile([30, 10, 20], 0)).toBe(10);
    expect(percentile([30, 10, 20], 1)).toBe(30);
  });

  it('interpolates between neighbours, like percentile_cont', () => {
    expect(percentile([10, 20, 30, 40], 0.5)).toBe(25);
    expect(percentile([10, 20, 30, 40], 0.25)).toBe(17.5);
    // 101 values from 0 to 100: the p1 is 1 and the p99 is 99.
    const hundred = Array.from({ length: 101 }, (_, index) => index);
    expect(percentile(hundred, 0.01)).toBeCloseTo(1);
    expect(percentile(hundred, 0.99)).toBeCloseTo(99);
  });

  it('agrees with the median', () => {
    const values = [7, 1, 9, 4, 4, 12];
    expect(percentile(values, 0.5)).toBe(median(values));
  });

  it('treats a fraction outside 0 to 1 as the nearest end', () => {
    expect(percentile([1, 2, 3], -1)).toBe(1);
    expect(percentile([1, 2, 3], 2)).toBe(3);
  });
});
