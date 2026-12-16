// The map's own layers, over the base map (baseStyle.ts): the searched area, the zone and the
// markers.
//
// Every location (a building) is a marker of its own at every zoom, in the colour of its price
// per m² (domain/colorScale.ts): from far away they are the dots of a chart, and where the dear
// homes are shows by itself. One without a known price per m² is grey, and one the portal no
// longer lists a grey ring with nothing in it. Closer in they carry their count and their price.
// A building with a favourite has an ink ring and is drawn over its neighbours; the one being
// pointed at and the open one are larger, with a thicker ring. A ring is ink because the five
// colours are the data's. No marker groups others (the owner's choice, 2026-12-15): where there
// are thousands, they are lighter from far away instead (`markerSize`).
import type { ExpressionSpecification, FilterSpecification } from 'maplibre-gl';
import type { LayerProps } from 'react-map-gl/maplibre';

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
export const COMPARE_SOURCE = 'compare';
export const ACTIVE_LAYER = 'loc-active';
export const HIT_LAYER = 'loc-hit';
/** The last layer of the locations to be added, so the one drawn on top of the others. */
export const TOP_LOCATIONS_LAYER = 'loc-count';
/** The last one of the highlight. */
export const TOP_HIGHLIGHT_LAYER = 'loc-active-count';

/**
 * The palette of `index.css`, as the plain strings MapLibre needs (it cannot read CSS variables).
 * `layers.test.ts` fails when the two files disagree.
 */
export const MAP_COLORS = {
  paper: '#ffffff',
  ink: '#16181d',
  rule: '#7d8490',
  'heat-1': '#2b6cb0',
  'heat-2': '#6fa7d8',
  'heat-3': '#e9c46a',
  'heat-4': '#ec8b4c',
  'heat-5': '#cc3a2b',
} as const;
const { paper: PAPER, ink: INK, rule: FAINT } = MAP_COLORS;
const BOLD = ['Noto Sans Bold'];
const REGULAR = ['Noto Sans Regular'];

/** The rectangle the pipeline searched: a dashed line under the markers. */
export const searchAreaOutline: LayerProps = {
  id: SEARCH_AREA_LAYER,
  type: 'line',
  paint: {
    'line-color': INK,
    'line-width': 1.25,
    'line-opacity': 0.4,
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

/**
 * The size of the markers where there are thousands of them (all the sales): small, and from far
 * away without their paper edge and a little transparent, so that they read as the colours of
 * the parts of the city and not as a carpet of dots. A group would show its count instead, and
 * the mean of its colours, which is nearly always the middle one.
 */
export const LIGHT_SIZE = 0.6;

/**
 * How large the markers are from far away, by how many there are: a thousand have to be small
 * to be told apart, and thirty can be seen without looking for them. Closer in they are all the
 * same size.
 */
export function markerSize(locations: number): number {
  if (locations <= 60) {
    return 2;
  }
  if (locations <= 250) {
    return 1.6;
  }
  if (locations <= 800) {
    return 1.25;
  }
  return locations <= 3000 ? 1 : LIGHT_SIZE;
}

/** The radius of a marker by zoom, `extra` pixels wider; a building's is larger. */
function radius(size: number, extra = 0): ExpressionSpecification {
  const stop = (one: number, several: number): ExpressionSpecification => [
    'case',
    ['>', ['get', 'count'], 1],
    several + extra,
    one + extra,
  ];
  const far = { one: 3.5 * size, several: 4.75 * size };
  return [
    'interpolate',
    ['linear'],
    ['zoom'],
    10,
    stop(2.5 * size, 3.25 * size),
    12,
    stop(far.one, far.several),
    14,
    stop(Math.max(5.5, far.one), Math.max(8.5, far.several)),
    16,
    stop(Math.max(8, far.one), Math.max(11, far.several)),
  ];
}

const isGone: ExpressionSpecification = ['==', ['get', 'muted'], true];
const HEAT: ExpressionSpecification = [
  'match',
  ['get', 'heat'],
  1,
  MAP_COLORS['heat-1'],
  2,
  MAP_COLORS['heat-2'],
  3,
  MAP_COLORS['heat-3'],
  4,
  MAP_COLORS['heat-4'],
  5,
  MAP_COLORS['heat-5'],
  FAINT,
];

const COLOUR: ExpressionSpecification = ['case', isGone, PAPER, HEAT];
/** The edge of a marker: paper, or the ring of one that is listed no more. */
const EDGE: ExpressionSpecification = ['case', isGone, FAINT, PAPER];

/**
 * The count on a marker: paper on the two dark colours, at the ends of the scale; ink on the
 * others and on grey.
 */
const ON_COLOUR: ExpressionSpecification = ['match', ['get', 'heat'], [1, 5], PAPER, INK];

const hasSeveral: FilterSpecification = ['>', ['get', 'count'], 1];
const isFavourite: FilterSpecification = ['==', ['get', 'fav'], true];

/**
 * The layers of the locations, in drawing order (later ones are on top), for markers of `size`
 * (`markerSize`).
 */
export function locationLayers(size: number): LayerProps[] {
  // The paper edge that keeps neighbours apart: thin while they are small and many, and none
  // while thousands are seen from far away. The ring of one that is listed no more has to show
  // from far away too.
  const light = size === LIGHT_SIZE;
  const edge: ExpressionSpecification = [
    'interpolate',
    ['linear'],
    ['zoom'],
    10,
    ['case', isGone, 1.25, light ? 0 : size <= 1 ? 0.5 : 1],
    ...(light ? [12.5, ['case', isGone, 1.25, 0] as ExpressionSpecification] : []),
    14,
    ['case', isGone, 2, 1.5],
  ];
  const opacity: ExpressionSpecification | number = light
    ? ['interpolate', ['linear'], ['zoom'], 12, 0.8, 14, 1]
    : 1;
  return [
    {
      // Invisible and larger than the marker: the only layer of locations that takes clicks.
      id: HIT_LAYER,
      type: 'circle',
      paint: { 'circle-radius': radius(size, 5), 'circle-opacity': 0 },
    },
    {
      id: 'loc-circles',
      type: 'circle',
      paint: {
        'circle-radius': radius(size),
        'circle-color': COLOUR,
        'circle-stroke-color': EDGE,
        'circle-stroke-width': edge,
        'circle-opacity': opacity,
        'circle-stroke-opacity': opacity,
      },
    },
    {
      // The ring of a building with a favourite: an ink disc, and its marker again over it, so
      // that no neighbour covers either.
      id: 'loc-favourite',
      type: 'circle',
      filter: isFavourite,
      paint: { 'circle-radius': radius(size, 3.5), 'circle-color': INK },
    },
    {
      id: 'loc-favourite-marker',
      type: 'circle',
      filter: isFavourite,
      paint: {
        'circle-radius': radius(size),
        'circle-color': COLOUR,
        'circle-stroke-color': EDGE,
        'circle-stroke-width': 1.5,
      },
    },
    {
      id: 'loc-price',
      type: 'symbol',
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
    },
    {
      id: TOP_LOCATIONS_LAYER,
      type: 'symbol',
      filter: hasSeveral,
      minzoom: 13.5,
      layout: {
        'text-field': ['to-string', ['get', 'count']],
        'text-font': BOLD,
        'text-size': 12,
        'text-allow-overlap': true,
      },
      paint: { 'text-color': ON_COLOUR },
    },
  ];
}

/**
 * The hovered and the selected location, from their own source, above every other marker: in
 * their colour, larger and with an ink ring, which is thicker for the selected one.
 */
export function highlightLayers(size: number): LayerProps[] {
  return [
    {
      id: 'loc-active-ring',
      type: 'circle',
      paint: {
        'circle-radius': radius(size, 5),
        'circle-color': INK,
        'circle-stroke-color': INK,
        'circle-stroke-width': ['match', ['get', 'state'], 'selected', 2.5, 1],
      },
    },
    {
      id: ACTIVE_LAYER,
      type: 'circle',
      paint: {
        'circle-radius': radius(size, 3),
        'circle-color': COLOUR,
        'circle-stroke-color': EDGE,
        'circle-stroke-width': 2,
      },
    },
    {
      id: TOP_HIGHLIGHT_LAYER,
      type: 'symbol',
      filter: hasSeveral,
      layout: {
        'text-field': ['to-string', ['get', 'count']],
        'text-font': BOLD,
        'text-size': 12,
        'text-allow-overlap': true,
        'text-ignore-placement': true,
      },
      paint: { 'text-color': ON_COLOUR },
    },
  ];
}

/** Where the letter of a compared listing is, from the centre of its marker, in pixels. */
const CORNER: [number, number] = [9, -9];

/**
 * The letters of the compared listings (`A` to `D`): an ink disc at the corner of the marker,
 * which keeps its colour in sight. It is wider where several of them share the place.
 */
export const COMPARE_LAYERS: LayerProps[] = [
  {
    id: 'cmp-discs',
    type: 'circle',
    paint: {
      'circle-radius': ['step', ['length', ['get', 'letters']], 9, 2, 12, 3, 16, 4, 20],
      'circle-color': INK,
      'circle-stroke-color': PAPER,
      'circle-stroke-width': 1.5,
      'circle-translate': CORNER,
    },
  },
  {
    id: 'cmp-letters',
    type: 'symbol',
    layout: {
      'text-field': ['get', 'letters'],
      'text-font': BOLD,
      'text-size': 12,
      'text-allow-overlap': true,
      'text-ignore-placement': true,
    },
    paint: { 'text-color': PAPER, 'text-translate': CORNER },
  },
];
