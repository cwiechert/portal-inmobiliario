// The rectangle the pipeline searched in its last run (table search_runs), drawn on the map so
// it is clear where listings can and cannot appear.
import type { SearchArea } from '@/data/schema';
import type { Bounds } from './locations';

export type AreaOutline = {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties: Record<string, never>;
    geometry: { type: 'Polygon'; coordinates: [number, number][][] };
  }>;
};

/** The rectangle as GeoJSON, or an empty collection when the area is not known. */
export function toAreaOutline(area: SearchArea | null): AreaOutline {
  if (area === null) {
    return { type: 'FeatureCollection', features: [] };
  }
  const { lon_min: west, lon_max: east, lat_min: south, lat_max: north } = area;
  const ring: [number, number][] = [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south],
  ];
  return {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } },
    ],
  };
}

export function areaBounds(area: SearchArea): Bounds {
  return [
    [area.lon_min, area.lat_min],
    [area.lon_max, area.lat_max],
  ];
}

/** The smallest box that contains every box given, or null when there is none. */
export function unionBounds(...boxes: Array<Bounds | null>): Bounds | null {
  const known = boxes.flatMap((box) => (box === null ? [] : [box]));
  if (known.length === 0) {
    return null;
  }
  return [
    [Math.min(...known.map((box) => box[0][0])), Math.min(...known.map((box) => box[0][1]))],
    [Math.max(...known.map((box) => box[1][0])), Math.max(...known.map((box) => box[1][1]))],
  ];
}
