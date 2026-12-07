import { useLayoutEffect, useRef } from 'react';
import { type MapRef, useMap } from 'react-map-gl/maplibre';
import type { Bounds } from '@/domain/locations';
import { DEFAULT_BOUNDS, FIRST_VIEW_PADDING } from './layers';

/** How the small map frames the matching listings: never closer than single buildings. */
const DOCK_FIT = { padding: 24, maxZoom: 15, duration: 0 } as const;
/** After the last change of the filters, so a text being typed moves the map once. */
const REFIT_PAUSE_MS = 200;

/**
 * The credits of the base map, folded behind their "i" button. MapLibre shows them in full
 * when a map becomes narrow and folds them at the first drag; unfolded they cover a sixth of
 * the small map, so here they start folded. The button opens them as always.
 */
function foldCredits(map: MapRef) {
  map
    .getContainer()
    .querySelector('.maplibregl-ctrl-attrib')
    ?.classList.remove('maplibregl-compact-show');
}

type Props = {
  /** True while the map is the small one of the table view. */
  docked: boolean;
  /** The box around the locations of the matching listings; null when nothing matches. */
  matchBounds: Bounds | null;
  /** What the map shows at first: where the big map goes when it never had a view of its own. */
  firstBounds: Bounds | null;
};

/**
 * The camera of the one map as it changes between the big map and the small one of the table
 * view. The same map moves from one box to the other, and MapLibre takes the size of its new
 * box by itself, a moment after the page changes: the camera is set once it has.
 *
 * Small, it shows every matching listing: when the table view opens and, after a short pause,
 * whenever the matching listings change. Not on hover, selection, page or order. With no
 * matching listing it stays where it is. Big again, it goes back to where it was left.
 */
export function DockCamera({ docked, matchBounds, firstBounds }: Props) {
  const { current: map } = useMap();
  /** Where the big map was when the table view took its place. */
  const left = useRef<{ center: [number, number]; zoom: number } | null>(null);
  /** Null until the first run: a map that starts small was never big. */
  const wasDocked = useRef<boolean | null>(null);
  // Read when the big map shows for the first time, and no reason to frame the small one: a
  // new box of the same listings arrives whenever one the portal dropped joins them.
  const first = useRef(firstBounds);
  first.current = firstBounds;

  // A layout effect: it must be listening before the browser tells MapLibre of the new size.
  useLayoutEffect(() => {
    if (!map) {
      return;
    }
    const frame = () => {
      if (matchBounds) {
        map.fitBounds(matchBounds, DOCK_FIT);
      }
    };
    const was = wasDocked.current;
    wasDocked.current = docked;

    if (was !== null && was !== docked) {
      const restore = () => {
        if (left.current) {
          map.jumpTo(left.current);
        } else {
          // The page opened in the table view: the big map starts as it would have.
          map.fitBounds(first.current ?? DEFAULT_BOUNDS, {
            padding: FIRST_VIEW_PADDING,
            duration: 0,
          });
        }
      };
      if (docked) {
        const { lng, lat } = map.getCenter();
        left.current = { center: [lng, lat], zoom: map.getZoom() };
      }
      const settle = docked
        ? () => {
            // After MapLibre's own answer to the new size, which unfolds them.
            foldCredits(map);
            frame();
          }
        : restore;
      // The two boxes are never the same size in practice; if they were, no "resize" would come.
      const box = map.getContainer();
      const canvas = map.getCanvas();
      if (box.clientWidth === canvas.clientWidth && box.clientHeight === canvas.clientHeight) {
        settle();
        return;
      }
      map.once('resize', settle);
      return () => {
        map.off('resize', settle);
      };
    }
    if (!docked) {
      return;
    }
    if (was === null) {
      // The page opened in the table view: the map was made in the small box.
      foldCredits(map);
      frame();
      return;
    }
    // The matching listings changed.
    const timer = setTimeout(frame, REFIT_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [map, docked, matchBounds]);

  return null;
}
