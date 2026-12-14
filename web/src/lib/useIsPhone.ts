// The widths at which the layout changes.
import { useCallback, useSyncExternalStore } from 'react';

/** True while the window matches the media query, which is a constant of this file. */
function useMedia(media: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const query = window.matchMedia(media);
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    },
    [media],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(media).matches);
}

/**
 * True while the window is narrower than 768 px: the phone layout, one thing at a time (design
 * 5.5, amendment 17). The same limit as Tailwind's `md:`; the styles say `max-md:` for it.
 */
export function useIsPhone(): boolean {
  return useMedia('(width < 48rem)');
}

/**
 * True where the filters have room for a column of their own: from 1280 px next to the map, and
 * from 1600 next to the table, which needs the width for its columns. Narrower, they open over
 * the page.
 */
export function useColumnFits(view: 'map' | 'table'): boolean {
  return useMedia(view === 'map' ? '(width >= 80rem)' : '(width >= 100rem)');
}
