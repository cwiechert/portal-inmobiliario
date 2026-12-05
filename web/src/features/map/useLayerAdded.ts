import { useCallback, useSyncExternalStore } from 'react';
import { useMap } from 'react-map-gl/maplibre';

/**
 * True once the map has the layer. Layers are drawn in the order they were added, and a
 * component that redraws on its own (on hover, while a zone is drawn) could add its layers before
 * the markers exist: it waits for them with this, then places its own above or below.
 */
export function useLayerAdded(layerId: string): boolean {
  const { current: map } = useMap();
  const subscribe = useCallback(
    (notify: () => void) => {
      map?.on('styledata', notify);
      return () => {
        map?.off('styledata', notify);
      };
    },
    [map],
  );
  return useSyncExternalStore(subscribe, () => map?.getLayer(layerId) !== undefined);
}
