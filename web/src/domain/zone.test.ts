import { describe, expect, it } from 'vitest';
import {
  corner,
  decodeZone,
  encodeZone,
  isInside,
  MAX_CORNERS,
  sameZone,
  toZoneShapes,
  type Zone,
  zoneFromBounds,
} from './zone';

const SQUARE: Zone = [
  { lat: -33.4, lon: -70.6 },
  { lat: -33.4, lon: -70.5 },
  { lat: -33.5, lon: -70.5 },
  { lat: -33.5, lon: -70.6 },
];

// An L: the square without its north-east quarter.
const L_SHAPE: Zone = [
  { lat: -33.4, lon: -70.6 },
  { lat: -33.4, lon: -70.55 },
  { lat: -33.45, lon: -70.55 },
  { lat: -33.45, lon: -70.5 },
  { lat: -33.5, lon: -70.5 },
  { lat: -33.5, lon: -70.6 },
];

describe('isInside', () => {
  it('tells inside from outside of a square', () => {
    expect(isInside(-33.45, -70.55, SQUARE)).toBe(true);
    expect(isInside(-33.39, -70.55, SQUARE)).toBe(false);
    expect(isInside(-33.45, -70.49, SQUARE)).toBe(false);
    expect(isInside(-33.51, -70.61, SQUARE)).toBe(false);
  });

  it('follows a shape that is not convex', () => {
    expect(isInside(-33.42, -70.58, L_SHAPE)).toBe(true);
    expect(isInside(-33.48, -70.52, L_SHAPE)).toBe(true);
    // The quarter that was cut out is inside the bounding box but outside the shape.
    expect(isInside(-33.42, -70.52, L_SHAPE)).toBe(false);
  });

  it('does not depend on the direction the corners were drawn in', () => {
    const reversed = [...L_SHAPE].reverse();
    expect(isInside(-33.42, -70.58, reversed)).toBe(true);
    expect(isInside(-33.42, -70.52, reversed)).toBe(false);
  });

  it('holds nothing without a shape', () => {
    expect(isInside(-33.45, -70.55, [])).toBe(false);
  });
});

describe('encodeZone and decodeZone', () => {
  it('writes latitude first with five decimals', () => {
    expect(encodeZone(SQUARE)).toBe(
      '-33.40000,-70.60000~-33.40000,-70.50000~-33.50000,-70.50000~-33.50000,-70.60000',
    );
  });

  it('round-trips', () => {
    expect(decodeZone(encodeZone(L_SHAPE))).toEqual(L_SHAPE);
  });

  it('keeps the precision of the URL', () => {
    expect(corner(-33.4123456789, -70.5987654321)).toEqual({ lat: -33.41235, lon: -70.59877 });
    const drawn = [corner(-33.4123456, -70.59), corner(-33.42, -70.58), corner(-33.43, -70.6)];
    expect(sameZone(decodeZone(encodeZone(drawn)) ?? [], drawn)).toBe(true);
  });

  it('refuses what is not a shape', () => {
    expect(decodeZone('')).toBeNull();
    expect(decodeZone('-33.4,-70.6')).toBeNull();
    expect(decodeZone('-33.4,-70.6~-33.4,-70.5')).toBeNull(); // two corners
    expect(decodeZone('-33.4,-70.6~-33.4,-70.5~abc,-70.5')).toBeNull();
    expect(decodeZone('-33.4,-70.6~-33.4,-70.5~-33.5')).toBeNull();
    expect(decodeZone('-33.4,-70.6~-33.4,-70.5~,-70.5')).toBeNull();
    expect(decodeZone('-33.4,-70.6~-33.4,-70.5~-33.5,-70.5,7')).toBeNull();
    expect(decodeZone('-133.4,-70.6~-33.4,-70.5~-33.5,-70.5')).toBeNull(); // not a latitude
    expect(decodeZone('-33.4,-270.6~-33.4,-70.5~-33.5,-70.5')).toBeNull(); // not a longitude
  });

  it('refuses more corners than a link should carry', () => {
    const many = Array.from({ length: MAX_CORNERS + 1 }, (_, index) =>
      corner(-33.4 - index / 1000, -70.6 + (index % 2) / 100),
    );
    expect(decodeZone(encodeZone(many))).toBeNull();
    expect(decodeZone(encodeZone(many.slice(0, MAX_CORNERS)))).toHaveLength(MAX_CORNERS);
  });
});

describe('zoneFromBounds', () => {
  it('turns a map view into its four corners', () => {
    const zone = zoneFromBounds([
      [-70.6, -33.5],
      [-70.5, -33.4],
    ]);
    expect(zone).toHaveLength(4);
    expect(isInside(-33.45, -70.55, zone)).toBe(true);
    expect(isInside(-33.39, -70.55, zone)).toBe(false);
  });
});

describe('toZoneShapes', () => {
  it('is empty without a zone or a drawing', () => {
    expect(toZoneShapes(null, null, null).features).toEqual([]);
  });

  it('closes the zone in use, longitude first as GeoJSON wants', () => {
    const [shape] = toZoneShapes(SQUARE, null, null).features;
    expect(shape?.geometry).toEqual({
      type: 'Polygon',
      coordinates: [
        [
          [-70.6, -33.4],
          [-70.5, -33.4],
          [-70.5, -33.5],
          [-70.6, -33.5],
          [-70.6, -33.4],
        ],
      ],
    });
  });

  it('draws the corners of a drawing and a line that follows the pointer', () => {
    const draft = SQUARE.slice(0, 2);
    const { features } = toZoneShapes(null, draft, { lat: -33.45, lon: -70.55 });
    expect(features.map((feature) => feature.geometry.type)).toEqual([
      'LineString',
      'Point',
      'Point',
    ]);
    expect(features[0]?.geometry.coordinates).toHaveLength(3);
    expect(features[1]?.properties).toEqual({ first: true });
    expect(features[2]?.properties).toEqual({ first: false });
  });

  it('draws one corner as a point, without a line', () => {
    const { features } = toZoneShapes(SQUARE, SQUARE.slice(0, 1), null);
    expect(features.map((feature) => feature.geometry.type)).toEqual(['Polygon', 'Point']);
  });
});
