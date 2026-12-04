import { describe, expect, it } from 'vitest';
import { areaBounds, toAreaOutline, unionBounds } from './searchArea';

const area = {
  run_at: '2026-12-04T12:57:49.12721',
  lat_min: -33.4309416,
  lat_max: -33.3622813,
  lon_min: -70.6045435,
  lon_max: -70.4960356,
};

describe('toAreaOutline', () => {
  it('draws the rectangle as one closed ring, longitude first', () => {
    const [feature] = toAreaOutline(area).features;
    expect(feature?.geometry.coordinates).toEqual([
      [
        [-70.6045435, -33.4309416],
        [-70.4960356, -33.4309416],
        [-70.4960356, -33.3622813],
        [-70.6045435, -33.3622813],
        [-70.6045435, -33.4309416],
      ],
    ]);
  });

  it('is empty when the area is not known', () => {
    expect(toAreaOutline(null)).toEqual({ type: 'FeatureCollection', features: [] });
  });
});

describe('areaBounds', () => {
  it('is west-south first, like the other bounds', () => {
    expect(areaBounds(area)).toEqual([
      [-70.6045435, -33.4309416],
      [-70.4960356, -33.3622813],
    ]);
  });
});

describe('unionBounds', () => {
  it('contains every box', () => {
    expect(
      unionBounds(
        [
          [-70.6, -33.43],
          [-70.5, -33.36],
        ],
        null,
        [
          [-70.62, -33.4],
          [-70.55, -33.3],
        ],
      ),
    ).toEqual([
      [-70.62, -33.43],
      [-70.5, -33.3],
    ]);
  });

  it('is null without boxes', () => {
    expect(unionBounds(null, null)).toBeNull();
  });
});
