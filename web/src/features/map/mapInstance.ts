// The live map, for code outside its own components: the comparison, and the test hook.
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { Bounds } from '@/domain/locations';
import { animationMs } from '@/lib/motion';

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

/** Moves the map to show a few places whole, never closer than the blocks around a building. */
export function frameOnMap(bounds: Bounds) {
  if (typeof current !== 'string') {
    current.fitBounds(bounds, { padding: 60, maxZoom: 15, duration: animationMs() });
  }
}
