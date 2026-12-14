// The base map: OpenFreeMap's "positron", in the greys of the app. It is the ground the
// coloured markers stand on, so the streets are there to find one's way and nothing else.
import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';

const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
/** After this long without the base map, the markers are drawn on a plain background. */
const PATIENCE_MS = 10_000;

/** The colours of the ground, a little darker for what is larger or more important. */
const GROUND = {
  land: '#f7f8f8',
  park: '#eaf0ea',
  wood: '#edf2ed',
  water: '#d9e6ec',
  building: '#f0f2f2',
  street: '#eceeef',
  road: '#e1e4e6',
  motorway: '#d3d8db',
  rail: '#e6e9ea',
  placeName: '#59646d',
  roadName: '#87919a',
} as const;

/** Used when the base map cannot be loaded: a plain background, so the markers still show. */
export const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  glyphs: GLYPHS_URL,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': GROUND.land } }],
};

function fillOf(id: string): string {
  if (id === 'water') {
    return GROUND.water;
  }
  if (id === 'park') {
    return GROUND.park;
  }
  if (id === 'landcover_wood') {
    return GROUND.wood;
  }
  return id === 'building' ? GROUND.building : GROUND.land;
}

function lineOf(id: string): string {
  // In this order: a casing is named after its road, which it must not take the colour of.
  const kinds: [RegExp, string][] = [
    [/waterway/, GROUND.water],
    [/casing/, GROUND.land],
    [/motorway/, GROUND.motorway],
    [/major/, GROUND.road],
    [/rail|boundary/, GROUND.rail],
  ];
  return kinds.find(([pattern]) => pattern.test(id))?.[1] ?? GROUND.street;
}

function recolourLayer(layer: LayerSpecification): LayerSpecification {
  switch (layer.type) {
    case 'background':
      return { ...layer, paint: { ...layer.paint, 'background-color': GROUND.land } };
    case 'fill': {
      const colour = fillOf(layer.id);
      return {
        ...layer,
        paint: { ...layer.paint, 'fill-color': colour, 'fill-outline-color': colour },
      };
    }
    case 'line':
      return { ...layer, paint: { ...layer.paint, 'line-color': lineOf(layer.id) } };
    case 'symbol':
      return {
        ...layer,
        paint: {
          ...layer.paint,
          'text-color': /place|label_/.test(layer.id) ? GROUND.placeName : GROUND.roadName,
          'text-halo-color': GROUND.land,
        },
      };
    default:
      return layer;
  }
}

/**
 * The style with the app's greys in the place of its own colours, by the names of its layers;
 * a layer it does not know takes the plainest one. Without the shields of the highways, which
 * stand out more than the markers.
 */
export function recolour(style: StyleSpecification): StyleSpecification {
  return {
    ...style,
    layers: style.layers.filter((layer) => !/shield/.test(layer.id)).map(recolourLayer),
  };
}

/** The base map in the app's greys. It never fails: at worst it is the plain background. */
export async function loadBaseStyle(): Promise<StyleSpecification> {
  try {
    const response = await fetch(STYLE_URL, { signal: AbortSignal.timeout(PATIENCE_MS) });
    if (!response.ok) {
      throw new Error(`The base map answered ${response.status}`);
    }
    return recolour((await response.json()) as StyleSpecification);
  } catch (error) {
    // Not an error of the app: the map works without its ground.
    console.warn('No base map:', error);
    return FALLBACK_STYLE;
  }
}
