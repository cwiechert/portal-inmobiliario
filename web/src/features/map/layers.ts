// The map's style pieces: base map, the listings source and its layers.
//
// Zoomed out, nearby locations merge into clusters that show how many listings they hold. From
// zoom 15 every location (a building) is its own marker, with a count when it has several
// listings. A listing is a filled petrol dot; a cluster is a paper disc with a petrol ring,
// lighter than the dots, because it is a sum and not a listing; copper is the one being pointed
// at. A building with a favourite has a second ring around its dot, and one the portal no longer
// lists is grey. Colour by price arrives with the market analysis.
import type { FilterSpecification, StyleSpecification } from 'maplibre-gl';
import type { LayerProps } from 'react-map-gl/maplibre';

export const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

/** Used when the base map cannot be loaded: a plain background, so the markers still show. */
export const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  glyphs: GLYPHS_URL,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#eef1f4' } }],
};

/** North-east Santiago, used only when there is no listing to fit the view to. */
export const DEFAULT_BOUNDS: [[number, number], [number, number]] = [
  [-70.68, -33.47],
  [-70.45, -33.3],
];

/** The room left around what the first view frames, in pixels. */
export const FIRST_VIEW_PADDING = 40;

export const SEARCH_AREA_SOURCE = 'search-area';
export const SEARCH_AREA_LAYER = 'search-area-outline';
export const ZONE_SOURCE = 'zone';
export const ZONE_LINE_LAYER = 'zone-line';
export const LOCATIONS_SOURCE = 'locations';
export const HIGHLIGHT_SOURCE = 'highlight';
export const ACTIVE_LAYER = 'loc-active';
export const CLUSTERS_LAYER = 'clusters';
/** The last layer of the listings source to be added, so the one drawn on top of the others. */
export const TOP_LOCATIONS_LAYER = 'cluster-count';
export const HIT_LAYER = 'loc-hit';

/** Options of the GeoJSON source. Clusters exist up to this zoom; one level in, none are left. */
export const CLUSTER_MAX_ZOOM = 14;
export const CLUSTER_OPTIONS = {
  cluster: true,
  clusterRadius: 44,
  clusterMaxZoom: CLUSTER_MAX_ZOOM,
  // A cluster adds up the listings of its locations (`point_count` would count buildings).
  clusterProperties: { listings: ['+', ['get', 'count']] },
} as const;

/**
 * The palette of `index.css`, as the plain strings MapLibre needs (it cannot read CSS variables).
 * `layers.test.ts` fails when the two files disagree.
 */
export const MAP_COLORS = {
  paper: '#ffffff',
  ink: '#1c2733',
  petrol: '#0f4c5c',
  copper: '#b4531f',
  rule: '#8a96a3',
} as const;
const { paper: PAPER, ink: INK, petrol: MARKER, copper: POINTED, rule: FAINT } = MAP_COLORS;
const BOLD = ['Noto Sans Bold'];
const REGULAR = ['Noto Sans Regular'];

/** The rectangle the pipeline searched: a dashed line under the markers. */
export const searchAreaOutline: LayerProps = {
  id: SEARCH_AREA_LAYER,
  type: 'line',
  paint: {
    'line-color': INK,
    'line-width': 1.25,
    'line-opacity': 0.55,
    'line-dasharray': [4, 3],
  },
};

/**
 * The zone drawn by the owner: a solid ink line (the searched area is the dashed one) around a
 * faint wash. While it is being drawn, its corners are paper dots; the first one is larger,
 * because clicking it closes the shape.
 */
const zoneFill: LayerProps = {
  id: 'zone-fill',
  type: 'fill',
  filter: ['==', ['geometry-type'], 'Polygon'],
  paint: { 'fill-color': INK, 'fill-opacity': 0.06 },
};

const zoneLine: LayerProps = {
  id: ZONE_LINE_LAYER,
  type: 'line',
  filter: ['!=', ['geometry-type'], 'Point'],
  layout: { 'line-join': 'round', 'line-cap': 'round' },
  paint: { 'line-color': INK, 'line-width': 1.75 },
};

const zoneCorners: LayerProps = {
  id: 'zone-corners',
  type: 'circle',
  filter: ['==', ['geometry-type'], 'Point'],
  paint: {
    'circle-radius': ['case', ['get', 'first'], 6, 4],
    'circle-color': PAPER,
    'circle-stroke-color': INK,
    'circle-stroke-width': 1.75,
  },
};

/** In drawing order. They go under the markers: see `ZoneLayer`. */
export const ZONE_LAYERS: LayerProps[] = [zoneFill, zoneLine, zoneCorners];

const clusters: LayerProps = {
  id: CLUSTERS_LAYER,
  type: 'circle',
  filter: ['has', 'point_count'],
  paint: {
    'circle-radius': ['step', ['get', 'listings'], 12, 25, 16, 100, 21, 400, 26],
    'circle-color': PAPER,
    'circle-opacity': 0.94,
    'circle-stroke-color': MARKER,
    'circle-stroke-width': 1.5,
  },
};

const clusterCount: LayerProps = {
  id: TOP_LOCATIONS_LAYER,
  type: 'symbol',
  filter: ['has', 'point_count'],
  layout: {
    'text-field': ['number-format', ['get', 'listings'], { locale: 'es-CL' }],
    'text-font': BOLD,
    'text-size': 12,
    'text-allow-overlap': true,
  },
  paint: { 'text-color': MARKER },
};

const isLocation: FilterSpecification = ['!', ['has', 'point_count']];
const hasSeveral: FilterSpecification = [
  'all',
  ['!', ['has', 'point_count']],
  ['>', ['get', 'count'], 1],
];

/** Invisible and a little larger than the marker: the only layer of locations that takes clicks. */
const locationHit: LayerProps = {
  id: HIT_LAYER,
  type: 'circle',
  filter: isLocation,
  paint: {
    'circle-radius': [
      'interpolate',
      ['linear'],
      ['zoom'],
      10,
      ['case', ['>', ['get', 'count'], 1], 9.5, 8.5],
      13,
      ['case', ['>', ['get', 'count'], 1], 12, 10.5],
      16,
      ['case', ['>', ['get', 'count'], 1], 17, 14],
    ],
    'circle-opacity': 0,
  },
};

/**
 * The ring of a building with a favourite: a petrol disc under its dot, wide enough to show
 * around the dot's paper edge. A shape and not a colour of its own, so it will still read when
 * the dots take the colours of the prices.
 */
const favouriteRing: LayerProps = {
  id: 'loc-favourite',
  type: 'circle',
  filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'fav'], true]],
  paint: {
    'circle-radius': [
      'interpolate',
      ['linear'],
      ['zoom'],
      10,
      ['case', ['>', ['get', 'count'], 1], 6.5, 5.5],
      13,
      ['case', ['>', ['get', 'count'], 1], 9.5, 8],
      16,
      ['case', ['>', ['get', 'count'], 1], 15, 12],
    ],
    'circle-color': MARKER,
  },
};

const locationCircles: LayerProps = {
  id: 'loc-circles',
  type: 'circle',
  filter: isLocation,
  paint: {
    'circle-radius': [
      'interpolate',
      ['linear'],
      ['zoom'],
      10,
      ['case', ['>', ['get', 'count'], 1], 3.5, 2.5],
      13,
      ['case', ['>', ['get', 'count'], 1], 6, 4.5],
      16,
      ['case', ['>', ['get', 'count'], 1], 11, 8],
    ],
    'circle-color': ['case', ['==', ['get', 'muted'], true], FAINT, MARKER],
    'circle-opacity': 0.92,
    'circle-stroke-color': PAPER,
    // A wider paper edge keeps the dot of a favourite apart from its ring.
    'circle-stroke-width': ['case', ['==', ['get', 'fav'], true], 1.5, 1],
  },
};

const locationCount: LayerProps = {
  id: 'loc-count',
  type: 'symbol',
  filter: hasSeveral,
  minzoom: 12.5,
  layout: {
    'text-field': ['to-string', ['get', 'count']],
    'text-font': BOLD,
    'text-size': 12,
    'text-allow-overlap': true,
  },
  paint: { 'text-color': PAPER },
};

const locationPrice: LayerProps = {
  id: 'loc-price',
  type: 'symbol',
  filter: isLocation,
  minzoom: 15,
  layout: {
    'text-field': ['get', 'label'],
    'text-font': REGULAR,
    'text-size': 12,
    'text-anchor': 'top',
    'text-offset': [0, 1],
    'text-optional': true,
  },
  paint: { 'text-color': INK, 'text-halo-color': PAPER, 'text-halo-width': 1.5 },
};

/**
 * The hovered and the selected location, from their own source so they show even where the
 * location itself is inside a cluster. Copper and larger than a normal marker; the selected one
 * also has an ink ring, so the two differ by more than colour.
 */
const active: LayerProps = {
  id: ACTIVE_LAYER,
  type: 'circle',
  paint: {
    'circle-radius': [
      'interpolate',
      ['linear'],
      ['zoom'],
      10,
      ['case', ['>', ['get', 'count'], 1], 6.5, 5.5],
      13,
      ['case', ['>', ['get', 'count'], 1], 9, 7.5],
      16,
      ['case', ['>', ['get', 'count'], 1], 14, 11],
    ],
    'circle-color': POINTED,
    'circle-stroke-color': ['match', ['get', 'state'], 'selected', INK, PAPER],
    'circle-stroke-width': ['match', ['get', 'state'], 'selected', 2.5, 2],
  },
};

const activeCount: LayerProps = {
  id: 'loc-active-count',
  type: 'symbol',
  filter: ['>', ['get', 'count'], 1],
  layout: {
    'text-field': ['to-string', ['get', 'count']],
    'text-font': BOLD,
    'text-size': 12,
    'text-allow-overlap': true,
    'text-ignore-placement': true,
  },
  paint: { 'text-color': PAPER },
};

export const HIGHLIGHT_LAYERS: LayerProps[] = [active, activeCount];

/** In drawing order: later layers are drawn on top. */
export const LOCATION_LAYERS: LayerProps[] = [
  locationHit,
  favouriteRing,
  locationCircles,
  locationCount,
  locationPrice,
  clusters,
  clusterCount,
];
