import { useEffect, useMemo, useState } from 'react';
import { Layer, type MapLayerMouseEvent, Source, useMap } from 'react-map-gl/maplibre';
import { type Corner, corner, toZoneShapes, type Zone } from '@/domain/zone';
import { useUiStore } from '@/state/uiStore';
import { HIT_LAYER, TOP_LOCATIONS_LAYER, ZONE_LAYERS, ZONE_SOURCE } from './layers';
import { useLayerAdded } from './useLayerAdded';

/**
 * Draws the zone that filters the listings and, while a new one is being drawn, its corners and
 * a line that follows the pointer. Only this component redraws as the pointer moves.
 */
export function ZoneLayer({ zone }: { zone: Zone | null }) {
  const draft = useUiStore((state) => state.draft);
  const drawing = draft !== null;
  const { current: map } = useMap();
  const [pointer, setPointer] = useState<Corner | null>(null);

  useEffect(() => {
    if (!map || !drawing) {
      return;
    }
    const follow = (event: MapLayerMouseEvent) =>
      setPointer(corner(event.lngLat.lat, event.lngLat.lng));
    const lose = () => setPointer(null);
    map.on('mousemove', follow);
    map.on('mouseout', lose);
    return () => {
      map.off('mousemove', follow);
      map.off('mouseout', lose);
    };
  }, [map, drawing]);

  const data = useMemo(
    () => toZoneShapes(zone, draft, drawing ? pointer : null),
    [zone, draft, drawing, pointer],
  );

  // Its layers go under the markers, so it waits until they exist.
  const markersAdded = useLayerAdded(TOP_LOCATIONS_LAYER);
  if (!markersAdded) {
    return null;
  }
  return (
    <Source id={ZONE_SOURCE} type="geojson" data={data}>
      {ZONE_LAYERS.map((layer) => (
        <Layer key={layer.id} beforeId={HIT_LAYER} {...layer} />
      ))}
    </Source>
  );
}
