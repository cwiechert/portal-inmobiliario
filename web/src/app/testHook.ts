// `window.__test`: helpers for Playwright and for driving the app by hand. Loaded only in the dev
// server and in mock mode (see main.tsx), never in a production build. The hover and click
// helpers of design 4.6 are added with hover and selection (milestone 8).
import type { QueryClient } from '@tanstack/react-query';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { activeListingsKey } from '@/data/listings';
import { LOCATIONS_SOURCE } from '@/features/map/layers';
import { getCurrentMap } from '@/features/map/mapInstance';

export type TestHook = {
  /** The MapLibre map, or null while it is loading or when it could not start. */
  readonly map: MapLibreMap | null;
  /**
   * Resolves once the listings have loaded, no query or mutation is pending, and the map has
   * drawn everything, labels included, and is not moving. Call it after signing in: on the login page it waits until a
   * sign-in gets that far.
   */
  whenIdle(): Promise<void>;
  /** How many locations the map source holds (not how many are on screen). */
  featureCount(): Promise<number>;
};

declare global {
  interface Window {
    __test?: TestHook;
  }
}

// False from every frame the map draws until its own `idle` event. Unlike `loaded()`, that
// event also waits for label placement and fades.
const settled = new WeakMap<MapLibreMap, boolean>();

function isSettled(map: MapLibreMap): boolean {
  if (!settled.has(map)) {
    settled.set(map, false);
    map.on('render', () => settled.set(map, false));
    map.on('idle', () => settled.set(map, true));
    map.triggerRepaint();
  }
  return settled.get(map) === true;
}

function liveMap(): MapLibreMap | null {
  const map = getCurrentMap();
  return typeof map === 'string' ? null : map;
}

export function installTestHook(queryClient: QueryClient) {
  const isIdle = () => {
    const map = getCurrentMap();
    const mapIdle =
      map === 'failed' ||
      (map !== 'pending' &&
        map.loaded() &&
        !map.isMoving() &&
        map.getSource(LOCATIONS_SOURCE) !== undefined &&
        isSettled(map));
    return (
      mapIdle &&
      queryClient.getQueryState(activeListingsKey)?.status === 'success' &&
      queryClient.isFetching() === 0 &&
      queryClient.isMutating() === 0
    );
  };

  window.__test = {
    get map() {
      return liveMap();
    },

    whenIdle: () =>
      new Promise((resolve) => {
        // Checked on every frame, and twice in a row, so work that a render is about to start
        // (a query, a map update) is counted.
        let idleFrames = 0;
        const check = () => {
          idleFrames = isIdle() ? idleFrames + 1 : 0;
          if (idleFrames >= 2) {
            resolve();
          } else {
            requestAnimationFrame(check);
          }
        };
        check();
      }),

    async featureCount() {
      const data = await liveMap()?.getSource<GeoJSONSource>(LOCATIONS_SOURCE)?.getData();
      return data?.type === 'FeatureCollection' ? data.features.length : 0;
    },
  };
}
