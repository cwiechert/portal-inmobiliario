import { useEffect, useMemo, useRef } from 'react';
import { Layer, Source, useMap } from 'react-map-gl/maplibre';
import { type LocationCollection, toHighlightCollection } from '@/domain/locations';
import { animationMs } from '@/lib/motion';
import { useUiStore } from '@/state/uiStore';
import { HIGHLIGHT_SOURCE, highlightLayers, TOP_LOCATIONS_LAYER } from './layers';
import { useLayerAdded } from './useLayerAdded';

/**
 * A selected marker closer than this to the edge of the map counts as out of view. The small
 * map of the table view frames the listings with less room around them than that (24 px), so
 * there only a marker at the very edge does.
 */
const VIEW_PADDING = 40;
const DOCK_VIEW_PADDING = 12;

type Props = {
  /** The markers of the map. */
  locations: LocationCollection;
  /** How large they are drawn (`markerSize`). */
  size: number;
  /** The location of the open listing or building, or null. */
  selectedKey: string | null;
  /** True while the map is the small one of the table view. */
  docked: boolean;
};

/**
 * Marks the hovered and the selected location on the map. Only this small component redraws when
 * the pointer moves from one listing to another; the map and its thousand markers do not.
 * Hover never moves the map. Selecting pans it, without zooming, only when the marker is out of
 * view. On a phone nothing hovers: the marked location is the one that was tapped.
 */
export function Highlight({ locations, size, selectedKey, docked }: Props) {
  const hoverKey = useUiStore((state) => state.hover.locKey ?? state.tapped);
  const featureByKey = useMemo(
    () => new Map(locations.features.map((feature) => [feature.properties.key, feature])),
    [locations],
  );
  const data = useMemo(
    () => toHighlightCollection(featureByKey, hoverKey, selectedKey),
    [featureByKey, hoverKey, selectedKey],
  );
  const layers = useMemo(() => highlightLayers(size), [size]);

  const { current: map } = useMap();
  // This component redraws on its own (on hover), so it could add its layers before the markers
  // exist and end up under them: it waits.
  const markersAdded = useLayerAdded(TOP_LOCATIONS_LAYER);
  const selected = selectedKey === null ? undefined : featureByKey.get(selectedKey);
  const [lon, lat] = selected?.geometry.coordinates ?? [];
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
    const padding = docked ? DOCK_VIEW_PADDING : VIEW_PADDING;
    const inView =
      point.x >= padding &&
      point.x <= width - padding &&
      point.y >= padding &&
      point.y <= height - padding;
    if (!inView) {
      map.easeTo({ center: [lon, lat], duration: animationMs() });
    }
  }, [map, selectedKey, lon, lat, docked]);

  if (!markersAdded) {
    return null;
  }
  return (
    <Source id={HIGHLIGHT_SOURCE} type="geojson" data={data}>
      {layers.map((layer) => (
        <Layer key={layer.id} {...layer} />
      ))}
    </Source>
  );
}
