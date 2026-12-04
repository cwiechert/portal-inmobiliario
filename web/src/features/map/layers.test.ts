import { describe, expect, it } from 'vitest';
import stylesheet from '@/index.css?raw';
import { MAP_COLORS } from './layers';

describe('MAP_COLORS', () => {
  // MapLibre cannot read CSS variables, so the map repeats four colours of the palette.
  it.each(Object.entries(MAP_COLORS))('%s is the colour index.css declares', (name, value) => {
    expect(stylesheet).toContain(`--${name}: ${value};`);
  });
});
