// The live map, for code outside React: the test hook now, the hover highlight later.
import type { Map as MapLibreMap } from 'maplibre-gl';

/**
 * 'pending' until the map has loaded; 'failed' when it could not start (no WebGL2) or its code
 * could not be downloaded.
 */
export type MapState = MapLibreMap | 'pending' | 'failed';

let current: MapState = 'pending';

export function setCurrentMap(state: MapState) {
  current = state;
}

export function getCurrentMap(): MapState {
  return current;
}
