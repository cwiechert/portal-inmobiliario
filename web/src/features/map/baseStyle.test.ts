import type { StyleSpecification } from 'maplibre-gl';
import { describe, expect, it } from 'vitest';
import { recolour } from './baseStyle';

const style: StyleSpecification = {
  version: 8,
  sources: { tiles: { type: 'vector', url: 'https://example.com/tiles' } },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#ff0000' } },
    { id: 'water', type: 'fill', source: 'tiles', paint: { 'fill-color': '#ff0000' } },
    {
      id: 'highway_motorway_casing',
      type: 'line',
      source: 'tiles',
      paint: { 'line-color': '#ff0000', 'line-width': 3 },
    },
    { id: 'highway_motorway_inner', type: 'line', source: 'tiles' },
    { id: 'label_city', type: 'symbol', source: 'tiles', paint: { 'text-color': '#ff0000' } },
    { id: 'road_shield_us', type: 'symbol', source: 'tiles' },
    { id: 'something_new', type: 'line', source: 'tiles', paint: { 'line-color': '#ff0000' } },
  ],
};

describe('recolour', () => {
  const { layers, sources } = recolour(style);
  const paintOf = (id: string) => layers.find((layer) => layer.id === id)?.paint;

  it('gives every layer a colour of the app and keeps the rest of its paint', () => {
    expect(JSON.stringify(layers)).not.toContain('#ff0000');
    expect(paintOf('highway_motorway_casing')).toMatchObject({ 'line-width': 3 });
    expect(sources).toEqual(style.sources);
  });

  it('tells a road from its casing', () => {
    expect(paintOf('highway_motorway_inner')).not.toEqual(paintOf('highway_motorway_casing'));
  });

  it('leaves out the shields of the highways, and no other layer', () => {
    expect(layers.map((layer) => layer.id)).toEqual(
      style.layers.map((layer) => layer.id).filter((id) => id !== 'road_shield_us'),
    );
  });

  it('does not change the style it was given', () => {
    expect(JSON.stringify(style)).toContain('#ff0000');
  });
});
