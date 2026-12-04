import * as maplibregl from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import {
  Layer,
  type MapLayerMouseEvent,
  type MapProps,
  Map as MapView,
  NavigationControl,
  Source,
} from 'react-map-gl/maplibre';
import type { ListingRow } from '@/data/schema';
import type { Bounds, LocationCollection, LocationGroup } from '@/domain/locations';
import type { AreaOutline } from '@/domain/searchArea';
import { en } from '@/i18n/en';
import { useUiStore } from '@/state/uiStore';
import { animationMs, Highlight } from './Highlight';
import { HoverPopup } from './HoverPopup';
import {
  CLUSTER_OPTIONS,
  CLUSTERS_LAYER,
  DEFAULT_BOUNDS,
  FALLBACK_STYLE,
  HIT_LAYER,
  LOCATION_LAYERS,
  LOCATIONS_SOURCE,
  SEARCH_AREA_SOURCE,
  STYLE_URL,
  searchAreaOutline,
} from './layers';
import { setCurrentMap } from './mapInstance';
import './mapSetup';

type Props = {
  locations: LocationCollection;
  /** The outline of the area the pipeline searched; empty when it is not known. */
  searchArea: AreaOutline;
  /** The area to show at first; the map does not follow later changes. */
  bounds: Bounds | null;
  /** For the hover popup and the highlight: the listings and the locations by key. */
  byId: ReadonlyMap<string, ListingRow>;
  groupByKey: ReadonlyMap<string, LocationGroup>;
  /** The location of the open listing or building, or null. */
  selectedKey: string | null;
  onLocationClick: (key: string) => void;
};

const INTERACTIVE_LAYERS = [CLUSTERS_LAYER, HIT_LAYER];

type Picked =
  | { kind: 'cluster'; id: number; center: [number, number] }
  | { kind: 'location'; key: string }
  | null;

/**
 * What a pointer at `point` is on, given the features of the interactive layers there (the one
 * drawn on top first).
 */
function pick(
  map: maplibregl.Map,
  point: maplibregl.Point,
  features: readonly maplibregl.MapGeoJSONFeature[],
): Picked {
  const top = features[0];
  if (!top) {
    return null;
  }
  const centerOf = (feature: maplibregl.MapGeoJSONFeature) =>
    (feature.geometry as { coordinates: [number, number] }).coordinates;
  if (top.layer.id === CLUSTERS_LAYER) {
    return { kind: 'cluster', id: Number(top.properties.cluster_id), center: centerOf(top) };
  }
  // The hit circles are larger than the markers, so those of close buildings overlap, and the
  // map lists the one drawn last first: the marker meant is the one nearest to the pointer.
  // (Clusters are drawn above the markers, so none of the features here is a cluster.)
  const distance = (feature: maplibregl.MapGeoJSONFeature) =>
    map.project(centerOf(feature)).dist(point);
  const nearest = features.reduce(
    (best, feature) => (distance(feature) < distance(best) ? feature : best),
    top,
  );
  return { kind: 'location', key: String(nearest.properties.key) };
}

function clearMapHover() {
  useUiStore.getState().clearHover('map');
}

export function ListingsMap(props: Props) {
  const { locations, searchArea, bounds, byId, groupByKey, selectedKey, onLocationClick } = props;
  const [mapStyle, setMapStyle] = useState<MapProps['mapStyle']>(STYLE_URL);
  const [failed, setFailed] = useState(false);
  const [cursor, setCursor] = useState('');
  // True once the style document has been read: later errors are single tiles, icons or fonts.
  const styleRead = useRef(false);

  useEffect(
    () => () => {
      setCurrentMap('pending');
      clearMapHover();
    },
    [],
  );

  const handleError: MapProps['onError'] = (event) => {
    if (event.target === null) {
      // The map could not be created at all, usually because WebGL2 is not available.
      setCurrentMap('failed');
      setFailed(true);
    } else if (!styleRead.current && mapStyle === STYLE_URL) {
      // The base map's style did not arrive: keep the markers on a plain background.
      setMapStyle(FALLBACK_STYLE);
    } else {
      console.error(event.error);
    }
  };

  const handleClick = (event: MapLayerMouseEvent) => {
    // Ask the map now. `event.features` is what react-map-gl found at the last mouse move, which
    // is out of date once the map has moved under a resting pointer (wheel zoom, an animation).
    const map = event.target;
    const layers = INTERACTIVE_LAYERS.filter((id) => map.getLayer(id));
    const picked = pick(map, event.point, map.queryRenderedFeatures(event.point, { layers }));
    if (picked?.kind === 'cluster') {
      // Zoom in to the level where the cluster splits.
      const source = map.getSource<maplibregl.GeoJSONSource>(LOCATIONS_SOURCE);
      void source?.getClusterExpansionZoom(picked.id).then((zoom) => {
        map.easeTo({ center: picked.center, zoom, duration: animationMs() });
      });
    } else if (picked) {
      onLocationClick(picked.key);
    }
  };

  // A mouse move brings the features under it, so they are current. A tap on a touch screen also
  // arrives as a mouse move, but a finger does not hover.
  const handleMouseMove = (event: MapLayerMouseEvent) => {
    if (!window.matchMedia('(hover: hover)').matches) {
      return;
    }
    const picked = pick(event.target, event.point, event.features ?? []);
    if (picked?.kind === 'location') {
      useUiStore.getState().setHover({ locKey: picked.key, listingId: null, source: 'map' });
    } else {
      clearMapHover();
    }
  };

  if (failed) {
    return (
      <p role="alert" className="flex h-full items-center justify-center p-6 text-center text-sm">
        {en.map.unavailable}
      </p>
    );
  }
  return (
    <MapView
      mapLib={maplibregl}
      mapStyle={mapStyle}
      initialViewState={{ bounds: bounds ?? DEFAULT_BOUNDS, fitBoundsOptions: { padding: 40 } }}
      minZoom={10}
      maxZoom={19}
      dragRotate={false}
      touchPitch={false}
      interactiveLayerIds={INTERACTIVE_LAYERS}
      cursor={cursor}
      onMouseEnter={() => setCursor('pointer')}
      onMouseLeave={() => setCursor('')}
      onMouseMove={handleMouseMove}
      // react-map-gl sends no "leave" when the pointer goes off the map while on a marker.
      onMouseOut={clearMapHover}
      // A map that moves (wheel zoom, an animation) carries the marker away from a still pointer.
      onMoveStart={clearMapHover}
      onClick={handleClick}
      onError={handleError}
      onStyleData={() => {
        styleRead.current = true;
      }}
      onLoad={(event) => {
        event.target.touchZoomRotate.disableRotation();
        setCurrentMap(event.target);
      }}
      style={{ width: '100%', height: '100%' }}
    >
      <NavigationControl showCompass={false} position="top-right" />
      {/* First, so its line is drawn under the markers. */}
      <Source id={SEARCH_AREA_SOURCE} type="geojson" data={searchArea}>
        <Layer {...searchAreaOutline} />
      </Source>
      <Source
        id={LOCATIONS_SOURCE}
        type="geojson"
        data={locations}
        promoteId="key"
        {...CLUSTER_OPTIONS}
      >
        {LOCATION_LAYERS.map((layer) => (
          <Layer key={layer.id} {...layer} />
        ))}
      </Source>
      <Highlight groupByKey={groupByKey} selectedKey={selectedKey} />
      <HoverPopup byId={byId} groupByKey={groupByKey} />
    </MapView>
  );
}
