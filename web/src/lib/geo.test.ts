import { describe, expect, it } from 'vitest';
import { distanceM } from './geo';

describe('distanceM', () => {
  const costanera = { lat: -33.4172, lon: -70.6066 };

  it('is zero for the same point, and the same both ways', () => {
    const arauco = { lat: -33.4022, lon: -70.5779 };
    expect(distanceM(costanera, costanera)).toBe(0);
    expect(distanceM(costanera, arauco)).toBeCloseTo(distanceM(arauco, costanera), 6);
  });

  it('measures a degree of latitude, and one of longitude that is shorter in Santiago', () => {
    expect(distanceM({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeCloseTo(111_195, 0);
    const east = distanceM(costanera, { ...costanera, lon: costanera.lon + 0.01 });
    expect(east).toBeGreaterThan(927);
    expect(east).toBeLessThan(929);
  });
});
