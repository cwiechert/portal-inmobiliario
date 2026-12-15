import { describe, expect, it } from 'vitest';
import stylesheet from '@/index.css?raw';
import { LIGHT_SIZE, locationLayers, MAP_COLORS, markerSize, TOP_LOCATIONS_LAYER } from './layers';

describe('MAP_COLORS', () => {
  // MapLibre cannot read CSS variables, so the map repeats these colours of the palette.
  it.each(Object.entries(MAP_COLORS))('%s is the colour index.css declares', (name, value) => {
    expect(stylesheet).toContain(`--${name}: ${value};`);
  });
});

describe('markerSize', () => {
  it('draws fewer markers larger', () => {
    expect([1, 60, 61, 250, 251, 800, 801, 3000, 3001].map(markerSize)).toEqual([
      2,
      2,
      1.6,
      1.6,
      1.25,
      1.25,
      1,
      1,
      LIGHT_SIZE,
    ]);
  });
});

describe('locationLayers', () => {
  // The other components wait for that layer before they add theirs (`useLayerAdded`).
  it('ends with the layer the highlight and the zone wait for', () => {
    expect(locationLayers(1).at(-1)?.id).toBe(TOP_LOCATIONS_LAYER);
  });

  // Thousands of markers, all the sales, are no carpet of dots from far away.
  it('draws thousands of markers lighter from far away, and as the others close in', () => {
    const paintOf = (size: number) => {
      const layer = locationLayers(size).find((one) => one.id === 'loc-circles');
      return (layer && 'paint' in layer ? layer.paint : {}) as Record<string, unknown>;
    };
    expect(paintOf(1)['circle-opacity']).toBe(1);
    const light = paintOf(markerSize(11_249));
    expect(light['circle-opacity']).toEqual(['interpolate', ['linear'], ['zoom'], 12, 0.8, 14, 1]);
    const [, , , far, farWidth, , , close, closeWidth] = light['circle-stroke-width'] as unknown[];
    expect([far, close]).toEqual([10, 14]);
    // No paper edge far away, the same one as the others close in; a ring keeps its edge.
    expect(farWidth).toEqual(['case', ['==', ['get', 'muted'], true], 1.25, 0]);
    expect(closeWidth).toEqual((paintOf(1)['circle-stroke-width'] as unknown[]).at(-1));
  });
});
