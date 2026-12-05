import { useEffect, useMemo, useRef } from 'react';
import { Layer, Source, useMap } from 'react-map-gl/maplibre';
import { type LocationGroup, toHighlightCollection } from '@/domain/locations';
import { animationMs } from '@/lib/motion';
import { useUiStore } from '@/state/uiStore';
import { HIGHLIGHT_LAYERS, HIGHLIGHT_SOURCE, TOP_LOCATIONS_LAYER } from './layers';
import { useLayerAdded } from './useLayerAdded';

/** A selected marker closer than this to the edge of the map counts as out of view. */
const VIEW_PADDING = 40;

type Props = {
  groupByKey: ReadonlyMap<string, LocationGroup>;
  /** The location of the open listing or building, or null. */
  selectedKey: string | null;
};

/**
 * Marks the hovered and the selected location on the map. Only this small component redraws when
 * the pointer moves from one listing to another; the map and its thousand markers do not.
 * Hover never moves the map. Selecting pans it, without zooming, only when the marker is out of
 * view. On a phone nothing hovers: the marked location is the one that was tapped.
 */
export function Highlight({ groupByKey, selectedKey }: Props) {
  const hoverKey = useUiStore((state) => state.hover.locKey ?? state.tapped);
  const data = useMemo(
    () => toHighlightCollection(groupByKey, hoverKey, selectedKey),
    [groupByKey, hoverKey, selectedKey],
  );

  const { current: map } = useMap();
  // This component redraws on its own (on hover), so it could add its layers before the markers
  // exist and end up under them: it waits.
  const markersAdded = useLayerAdded(TOP_LOCATIONS_LAYER);
  const selected = selectedKey === null ? undefined : groupByKey.get(selectedKey);
  const lon = selected?.lon;
  const lat = selected?.lat;
  // The selection the map has already answered to. A filter that takes the selected marker away
  // and brings it back is not a new selection, and filters never move the map.
  const answered = useRef<string | null>(null);
  useEffect(() => {
    if (!map || answered.current === selectedKey) {
      return;
    }
    answered.current = selectedKey;
    if (lon === undefined || lat === undefined) {
      return;
    }
    const point = map.project([lon, lat]);
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const inView =
      point.x >= VIEW_PADDING &&
      point.x <= width - VIEW_PADDING &&
      point.y >= VIEW_PADDING &&
      point.y <= height - VIEW_PADDING;
    if (!inView) {
      map.easeTo({ center: [lon, lat], duration: animationMs() });
    }
  }, [map, selectedKey, lon, lat]);

  if (!markersAdded) {
    return null;
  }
  return (
    <Source id={HIGHLIGHT_SOURCE} type="geojson" data={data}>
      {HIGHLIGHT_LAYERS.map((layer) => (
        <Layer key={layer.id} {...layer} />
      ))}
    </Source>
  );
}
