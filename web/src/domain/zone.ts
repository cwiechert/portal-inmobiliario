// A zone: the shape the owner draws on the map to keep only the listings inside it. It is a
// filter like the others, so it lives in the URL (`?zone=`), written as its corners.
import type { Bounds } from './locations';

export type Corner = { lat: number; lon: number };
/** The corners in the order they were drawn; the last one joins the first. */
export type Zone = readonly Corner[];

export const MIN_CORNERS = 3;
/** Keeps a link short: 40 corners are about 800 characters. */
export const MAX_CORNERS = 40;

/** Five decimals are about one metre, far finer than a hand-drawn line. */
const DECIMALS = 5;
const SEPARATOR = '~';

function round(value: number): number {
  return Number(value.toFixed(DECIMALS));
}

/** A corner at the precision the URL keeps, so a zone is the same before and after a reload. */
export function corner(lat: number, lon: number): Corner {
  return { lat: round(lat), lon: round(lon) };
}

/**
 * True when the point is inside the zone (even-odd rule: a ray from the point crosses the outline
 * an odd number of times). Latitude and longitude are used as flat coordinates, which is exact
 * enough for a part of one city.
 */
export function isInside(lat: number, lon: number, zone: Zone): boolean {
  let inside = false;
  for (let index = 0; index < zone.length; index += 1) {
    const a = zone[index] as Corner;
    const b = zone[(index + zone.length - 1) % zone.length] as Corner;
    const straddles = a.lat > lat !== b.lat > lat;
    if (straddles && lon < a.lon + ((b.lon - a.lon) * (lat - a.lat)) / (b.lat - a.lat)) {
      inside = !inside;
    }
  }
  return inside;
}

/** `-33.41000,-70.57000~-33.42000,-70.55000~…`: latitude first, like a location key. */
export function encodeZone(zone: Zone): string {
  return zone
    .map(({ lat, lon }) => `${lat.toFixed(DECIMALS)},${lon.toFixed(DECIMALS)}`)
    .join(SEPARATOR);
}

/** Reads what `encodeZone` wrote. Null for anything that is not a shape on the globe. */
export function decodeZone(text: string): Zone | null {
  const corners: Corner[] = [];
  for (const part of text.split(SEPARATOR)) {
    const numbers = part.split(',');
    const [lat, lon] = numbers.map(Number);
    const valid =
      numbers.length === 2 &&
      numbers.every((number) => number.trim() !== '') &&
      lat !== undefined &&
      lon !== undefined &&
      Number.isFinite(lat) &&
      Number.isFinite(lon) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lon) <= 180;
    if (!valid) {
      return null;
    }
    corners.push(corner(lat, lon));
  }
  return corners.length >= MIN_CORNERS && corners.length <= MAX_CORNERS ? corners : null;
}

export function sameZone(a: Zone, b: Zone): boolean {
  return encodeZone(a) === encodeZone(b);
}

/** The rectangle of a map view as a zone. */
export function zoneFromBounds([[west, south], [east, north]]: Bounds): Zone {
  return [corner(north, west), corner(north, east), corner(south, east), corner(south, west)];
}

type Position = [number, number];

export type ZoneFeature =
  | {
      type: 'Feature';
      properties: Record<string, never>;
      geometry: { type: 'Polygon'; coordinates: Position[][] };
    }
  | {
      type: 'Feature';
      properties: Record<string, never>;
      geometry: { type: 'LineString'; coordinates: Position[] };
    }
  | {
      type: 'Feature';
      /** The first corner is the one to click to close the shape. */
      properties: { first: boolean };
      geometry: { type: 'Point'; coordinates: Position };
    };

export type ZoneShapes = { type: 'FeatureCollection'; features: ZoneFeature[] };

const position = ({ lat, lon }: Corner): Position => [lon, lat];

/**
 * What the map draws: the zone in use as a closed shape and, while one is being drawn, its
 * corners and the line through them, which follows the pointer.
 */
export function toZoneShapes(
  zone: Zone | null,
  draft: readonly Corner[] | null,
  pointer: Corner | null,
): ZoneShapes {
  const features: ZoneFeature[] = [];
  const [first] = zone ?? [];
  if (zone && first) {
    const ring = [...zone, first].map(position);
    features.push({
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: [ring] },
    });
  }
  if (draft) {
    const line = [...draft, ...(pointer ? [pointer] : [])].map(position);
    if (line.length >= 2) {
      features.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: line },
      });
    }
    draft.forEach((point, index) => {
      features.push({
        type: 'Feature',
        properties: { first: index === 0 },
        geometry: { type: 'Point', coordinates: position(point) },
      });
    });
  }
  return { type: 'FeatureCollection', features };
}
