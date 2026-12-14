import { describe, expect, it } from 'vitest';
import stylesheet from '@/index.css?raw';
import { locationLayers, MAP_COLORS, markerSize, TOP_LOCATIONS_LAYER } from './layers';

describe('MAP_COLORS', () => {
  // MapLibre cannot read CSS variables, so the map repeats these colours of the palette.
  it.each(Object.entries(MAP_COLORS))('%s is the colour index.css declares', (name, value) => {
    expect(stylesheet).toContain(`--${name}: ${value};`);
  });
});

describe('markerSize', () => {
  it('draws fewer markers larger', () => {
    expect([1, 60, 61, 250, 251, 800, 801, 3000, 3001].map(markerSize)).toEqual([
      2, 2, 1.6, 1.6, 1.25, 1.25, 1, 1, 0.8,
    ]);
  });
});

describe('locationLayers', () => {
  // The other components wait for that layer before they add theirs (`useLayerAdded`).
  it('ends with the layer the highlight and the zone wait for', () => {
    expect(locationLayers(1).at(-1)?.id).toBe(TOP_LOCATIONS_LAYER);
  });
});
