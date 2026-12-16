// `window.__test`: helpers for Playwright and for driving the app by hand. Loaded only in the dev
// server and in mock mode (see main.tsx), never in a production build.
import type { QueryClient } from '@tanstack/react-query';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import type { UserStatePatch } from '@/api/types';
import { activeListingsKey } from '@/data/listings';
import { LOCATIONS_SOURCE } from '@/features/map/layers';
import { getCurrentMap } from '@/features/map/mapInstance';

export type TestHook = {
  /** The MapLibre map, or null while it is loading or when it could not start. */
  readonly map: MapLibreMap | null;
  /**
   * Resolves once the load of the listings on screen has ended (well or not), no query or
   * mutation is pending, and the map has drawn everything, labels included, and is not moving.
   * Call it after signing in: on the login page it waits until a sign-in gets that far. The map
   * is only made once a first load went well, so it never resolves if that one fails.
   */
  whenIdle(): Promise<void>;
  /** How many locations the map source holds (not how many are on screen). */
  featureCount(): Promise<number>;
  /**
   * Where a location (key `lat,lon`, as in `?loc=`) is drawn, in viewport coordinates as the
   * mouse uses them. Null without a map or for a key that is not two numbers.
   */
  screenPoint(locKey: string): { x: number; y: number } | null;
  /** Makes the next write of a mark fail, once (mock mode only). */
  failNextWrite(): void;
  /** Makes the next reading of the marks fail, and the one more try it gets (mock mode only). */
  failNextRead(): void;
  /** Makes the next reading of a listing's page fail, and its one more try (mock mode only). */
  failNextPage(): void;
  /** Makes the next reading of a price history fail, and its one more try (mock mode only). */
  failNextHistory(): void;
  /** Makes the next load of the listings fail, and its one more try (mock mode only). */
  failNextListings(): void;
  /**
   * A mark made with the same account on another device: the next reading of the marks brings
   * it (mock mode only).
   */
  markElsewhere(patch: UserStatePatch): void;
  /** Moves a pretend mouse onto a location's marker. */
  hoverLocation(locKey: string): void;
  /** Clicks a location's marker with a pretend mouse. */
  clickLocation(locKey: string): void;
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

function screenPoint(locKey: string): { x: number; y: number } | null {
  const map = liveMap();
  const [lat, lon] = locKey.split(',').map(Number);
  if (!map || lat === undefined || lon === undefined || Number.isNaN(lat) || Number.isNaN(lon)) {
    return null;
  }
  const point = map.project([lon, lat]);
  const box = map.getCanvas().getBoundingClientRect();
  return { x: box.left + point.x, y: box.top + point.y };
}

/** Sends the mouse events of `types`, in order, to the map at a location's marker. */
function sendMouse(locKey: string, types: string[]) {
  const at = screenPoint(locKey);
  const canvas = liveMap()?.getCanvas();
  if (!at || !canvas) {
    return;
  }
  for (const type of types) {
    canvas.dispatchEvent(
      new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: at.x,
        clientY: at.y,
        button: 0,
      }),
    );
  }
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
    const loads = queryClient
      .getQueryCache()
      .findAll({ queryKey: activeListingsKey, type: 'active' });
    return (
      mapIdle &&
      loads.length > 0 &&
      loads.every(({ state }) => state.status !== 'pending' || state.fetchStatus === 'paused') &&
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

    failNextWrite() {
      // Read, and removed, by the mock Api. Against the real server it does nothing.
      sessionStorage.setItem('pi:mock-fail-next-write', '1');
    },

    failNextRead() {
      // A reading that fails is tried once more (data/queryClient.ts): both fail.
      sessionStorage.setItem('pi:mock-fail-reads', '2');
    },

    failNextPage() {
      sessionStorage.setItem('pi:mock-fail-pages', '2');
    },

    failNextHistory() {
      sessionStorage.setItem('pi:mock-fail-histories', '2');
    },

    failNextListings() {
      sessionStorage.setItem('pi:mock-fail-listings', '2');
    },

    markElsewhere(patch) {
      // Read, and removed, by the mock Api at its next reading of the marks.
      const key = 'pi:mock-marked-elsewhere';
      const waiting = JSON.parse(sessionStorage.getItem(key) ?? '[]') as UserStatePatch[];
      sessionStorage.setItem(key, JSON.stringify([...waiting, patch]));
    },

    screenPoint,
    hoverLocation: (locKey) => sendMouse(locKey, ['mousemove']),
    clickLocation: (locKey) => sendMouse(locKey, ['mousemove', 'mousedown', 'mouseup', 'click']),
  };
}
