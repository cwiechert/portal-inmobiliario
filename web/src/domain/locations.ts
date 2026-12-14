// Listings grouped by the point they sit on. Many listings share one building (up to 18 in the
// real data), so the map draws one marker per location, never one per listing.
import type { ListingRow } from '@/data/schema';
import { median } from '@/lib/stats';
import { type HeatLevel, type HeatScale, heatLevel } from './colorScale';
import type { Marks } from './marks';
import { amountOf, perM2Of } from './price';

export type LocationGroup = { key: string; lat: number; lon: number; ids: string[] };

/** What the map layers can read from a marker. A property is left out when it has no value. */
export type LocationProperties = {
  key: string;
  /** Listings at this point. */
  count: number;
  /** How dear its m² is (`domain/colorScale.ts`): the colour of the marker. */
  heat?: HeatLevel;
  /** The short price shown under the marker when zoomed in. */
  label?: string;
  /** One of its listings is a favourite: the marker gets a ring. */
  fav?: true;
  /** The portal lists none of its listings any more: the marker is a ring, without a `heat`. */
  muted?: true;
};

export type LocationFeature = {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: LocationProperties;
};

export type LocationCollection = { type: 'FeatureCollection'; features: LocationFeature[] };

/** `[[west, south], [east, north]]`, the order MapLibre expects. */
export type Bounds = [[number, number], [number, number]];

/** Six decimals are about 0.1 m: the same building always gives the same key. */
export function locationKey(lat: number, lon: number): string {
  return `${lat.toFixed(6)},${lon.toFixed(6)}`;
}

/** One group per distinct coordinate, in order of first appearance; ids keep the input order. */
export function groupByLocation(listings: readonly ListingRow[]): LocationGroup[] {
  const byKey = new Map<string, LocationGroup>();
  for (const listing of listings) {
    const key = locationKey(listing.lat, listing.lon);
    const group = byKey.get(key);
    if (group) {
      group.ids.push(listing.id);
    } else {
      byKey.set(key, { key, lat: listing.lat, lon: listing.lon, ids: [listing.id] });
    }
  }
  return [...byKey.values()];
}

/** The price per m² that stands for several listings of a mode: the median of the known ones. */
export function medianPerM2(members: readonly ListingRow[]): number | null {
  return median(members.flatMap((row) => perM2Of(row) ?? []));
}

/**
 * The GeoJSON the map draws: one point per group. `labelFor` turns the lowest price of a group
 * (`amountOf`: pesos for a rent, UF for a sale) into the text under the marker; `isLowest` says
 * that there are others above it: the group has several listings, or its one is a project.
 * `marks` tells which groups hold a favourite, and `scale` the colour of each.
 */
export function toLocationCollection(
  groups: readonly LocationGroup[],
  byId: ReadonlyMap<string, ListingRow>,
  labelFor: (price: number, isLowest: boolean) => string,
  marks: Marks,
  scale: HeatScale | null,
): LocationCollection {
  const features = groups.map((group): LocationFeature => {
    const members = group.ids.flatMap((id) => byId.get(id) ?? []);
    const properties: LocationProperties = { key: group.key, count: group.ids.length };

    const prices = members.flatMap((row) => amountOf(row) ?? []);
    if (prices.length > 0) {
      const isLowest = group.ids.length > 1 || members.some((row) => row.is_project);
      properties.label = labelFor(Math.min(...prices), isLowest);
    }
    if (group.ids.some((id) => marks.get(id)?.status === 'favorite')) {
      properties.fav = true;
    }
    if (members.length > 0 && members.every((row) => row.delisted_at !== null)) {
      properties.muted = true;
    } else {
      const heat = heatLevel(medianPerM2(members), scale);
      if (heat !== null) {
        properties.heat = heat;
      }
    }
    return {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [group.lon, group.lat] },
      properties,
    };
  });
  return { type: 'FeatureCollection', features };
}

export type HighlightState = 'hover' | 'selected';

/** The marker it stands over, and why it is drawn above the others. */
export type HighlightFeature = Omit<LocationFeature, 'properties'> & {
  properties: LocationProperties & { state: HighlightState };
};

export type HighlightCollection = { type: 'FeatureCollection'; features: HighlightFeature[] };

/**
 * The markers drawn above everything else: the location under the pointer and the selected one,
 * from a source of their own, so that the thousands of the other one are not drawn again at
 * each move. The selected one comes last, so it is drawn on top.
 */
export function toHighlightCollection(
  featureByKey: ReadonlyMap<string, LocationFeature>,
  hoverKey: string | null,
  selectedKey: string | null,
): HighlightCollection {
  const features: HighlightFeature[] = [];
  const add = (key: string | null, state: HighlightState) => {
    const feature = key === null ? undefined : featureByKey.get(key);
    if (feature) {
      features.push({ ...feature, properties: { ...feature.properties, state } });
    }
  };
  if (hoverKey !== selectedKey) {
    add(hoverKey, 'hover');
  }
  add(selectedKey, 'selected');
  return { type: 'FeatureCollection', features };
}

/** The box that contains every group, or null when there are none. */
export function boundsOf(groups: readonly LocationGroup[]): Bounds | null {
  if (groups.length === 0) {
    return null;
  }
  let west = Number.POSITIVE_INFINITY;
  let south = Number.POSITIVE_INFINITY;
  let east = Number.NEGATIVE_INFINITY;
  let north = Number.NEGATIVE_INFINITY;
  for (const group of groups) {
    west = Math.min(west, group.lon);
    east = Math.max(east, group.lon);
    south = Math.min(south, group.lat);
    north = Math.max(north, group.lat);
  }
  return [
    [west, south],
    [east, north],
  ];
}
