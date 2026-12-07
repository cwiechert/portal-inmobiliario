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
import { corner, type Zone } from '@/domain/zone';
import { en } from '@/i18n/en';
import { animationMs } from '@/lib/motion';
import { useIsPhone } from '@/lib/useIsPhone';
import { finishDraft, useUiStore } from '@/state/uiStore';
import { DockCamera } from './DockCamera';
import { Highlight } from './Highlight';
import { HoverPopup } from './HoverPopup';
import {
  CLUSTER_OPTIONS,
  CLUSTERS_LAYER,
  DEFAULT_BOUNDS,
  FALLBACK_STYLE,
  FIRST_VIEW_PADDING,
  HIT_LAYER,
  LOCATION_LAYERS,
  LOCATIONS_SOURCE,
  SEARCH_AREA_SOURCE,
  STYLE_URL,
  searchAreaOutline,
} from './layers';
import { setCurrentMap } from './mapInstance';
import './mapSetup';
import { ZoneControls } from './ZoneControls';
import { ZoneLayer } from './ZoneLayer';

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
  /** A click on a marker, with its location; null for a click anywhere else on the map. */
  onLocationClick: (key: string | null) => void;
  /** The zone drawn on the map that filters the listings, or null. */
  zone: Zone | null;
  onZone: (zone: Zone | null) => void;
  /**
   * True while the map is the small one of the table view: it keeps every matching listing in
   * view (`matchBounds`), and has no controls to draw a zone.
   */
  docked: boolean;
  /** The box around the locations of the matching listings; null when nothing matches. */
  matchBounds: Bounds | null;
};

const INTERACTIVE_LAYERS = [CLUSTERS_LAYER, HIT_LAYER];
/** A click this close to a corner of the zone being drawn counts as a click on it. */
const CORNER_REACH_PX = 12;
/**
 * On a phone a tap that misses every marker goes to the nearest one whose centre is this
 * close: with it a marker is a target 44 px across, like every other control there.
 */
const TAP_REACH_PX = 22;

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

/**
 * What a finger meant by a tap at `point` that is on nothing: of the markers and clusters
 * with their centre within reach, the nearest, alone in a list for `pick`.
 */
function withinReach(
  map: maplibregl.Map,
  point: maplibregl.Point,
  layers: string[],
): maplibregl.MapGeoJSONFeature[] {
  const around: [maplibregl.PointLike, maplibregl.PointLike] = [
    [point.x - TAP_REACH_PX, point.y - TAP_REACH_PX],
    [point.x + TAP_REACH_PX, point.y + TAP_REACH_PX],
  ];
  const distance = (feature: maplibregl.MapGeoJSONFeature) =>
    map.project((feature.geometry as { coordinates: [number, number] }).coordinates).dist(point);
  const [nearest] = map
    .queryRenderedFeatures(around, { layers })
    .filter((feature) => distance(feature) <= TAP_REACH_PX)
    .sort((a, b) => distance(a) - distance(b));
  return nearest ? [nearest] : [];
}

function clearMapHover() {
  useUiStore.getState().clearHover('map');
}

/**
 * A click while a zone is being drawn. On the first corner it closes the shape; on the corner
 * just added it does nothing (the second click of a double click); anywhere else it adds a corner.
 */
function drawClick(event: MapLayerMouseEvent, onZone: (zone: Zone) => void) {
  const { draft, addDraftCorner } = useUiStore.getState();
  if (!draft) {
    return;
  }
  const reaches = (at: { lat: number; lon: number } | undefined) =>
    at !== undefined && event.target.project([at.lon, at.lat]).dist(event.point) <= CORNER_REACH_PX;
  if (draft.length > 1 && reaches(draft[0])) {
    finishDraft(onZone);
  } else if (!reaches(draft[draft.length - 1])) {
    addDraftCorner(corner(event.lngLat.lat, event.lngLat.lng));
  }
}

export function ListingsMap(props: Props) {
  const { locations, searchArea, bounds, byId, groupByKey, selectedKey, onLocationClick } = props;
  const { zone, onZone, docked, matchBounds } = props;
  const [mapStyle, setMapStyle] = useState<MapProps['mapStyle']>(STYLE_URL);
  const [failed, setFailed] = useState(false);
  const [cursor, setCursor] = useState('');
  const phone = useIsPhone();
  // Changes only when a drawing starts or ends, so the map does not redraw per corner.
  const drawing = useUiStore((state) => state.draft !== null);
  // True once the style document has been read: later errors are single tiles, icons or fonts.
  const styleRead = useRef(false);
  // When a click closed the zone being drawn. The rest of a double click on that spot must not
  // open the marker under it or zoom in.
  const zoneClosedAt = useRef(Number.NEGATIVE_INFINITY);
  const justClosedZone = (event: MapLayerMouseEvent) =>
    event.originalEvent.timeStamp - zoneClosedAt.current < 500;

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
    if (useUiStore.getState().draft) {
      drawClick(event, onZone);
      if (!useUiStore.getState().draft) {
        zoneClosedAt.current = event.originalEvent.timeStamp;
      }
      return;
    }
    if (justClosedZone(event)) {
      return;
    }
    // Ask the map now. `event.features` is what react-map-gl found at the last mouse move, which
    // is out of date once the map has moved under a resting pointer (wheel zoom, an animation).
    const map = event.target;
    const layers = INTERACTIVE_LAYERS.filter((id) => map.getLayer(id));
    let features = map.queryRenderedFeatures(event.point, { layers });
    if (features.length === 0 && phone) {
      // A finger is blunter than a pointer, and a marker is smaller than a fingertip.
      features = withinReach(map, event.point, layers);
    }
    const picked = pick(map, event.point, features);
    if (picked?.kind === 'cluster') {
      // Zoom in to the level where the cluster splits.
      const source = map.getSource<maplibregl.GeoJSONSource>(LOCATIONS_SOURCE);
      void source?.getClusterExpansionZoom(picked.id).then((zoom) => {
        map.easeTo({ center: picked.center, zoom, duration: animationMs() });
      });
    }
    onLocationClick(picked?.kind === 'location' ? picked.key : null);
  };

  // A mouse move brings the features under it, so they are current. A tap on a touch screen also
  // arrives as a mouse move, but a finger does not hover.
  const handleMouseMove = (event: MapLayerMouseEvent) => {
    // While a zone is being drawn, the markers are only a background.
    if (useUiStore.getState().draft || !window.matchMedia('(hover: hover)').matches) {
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
      initialViewState={{
        bounds: bounds ?? DEFAULT_BOUNDS,
        fitBoundsOptions: { padding: FIRST_VIEW_PADDING },
      }}
      // The small map of the table view holds every matching listing, also in a low window (a
      // phone on its side), which takes a wider view than the big map has any use for.
      minZoom={docked ? 8 : 10}
      maxZoom={19}
      dragRotate={false}
      touchPitch={false}
      interactiveLayerIds={INTERACTIVE_LAYERS}
      cursor={drawing ? 'crosshair' : cursor}
      onMouseEnter={() => setCursor('pointer')}
      onMouseLeave={() => setCursor('')}
      onMouseMove={handleMouseMove}
      // react-map-gl sends no "leave" when the pointer goes off the map while on a marker.
      onMouseOut={clearMapHover}
      // A map that moves (wheel zoom, an animation) carries the marker away from a still pointer.
      onMoveStart={clearMapHover}
      onClick={handleClick}
      onDblClick={(event) => {
        // A double click closes the shape instead of zooming in.
        if (useUiStore.getState().draft) {
          event.preventDefault();
          finishDraft(onZone);
        } else if (justClosedZone(event)) {
          event.preventDefault();
        }
      }}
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
      {/* On a phone two fingers zoom, and the buttons would be too small to tap. */}
      {!phone && <NavigationControl showCompass={false} position="top-right" />}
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
      <ZoneLayer zone={zone} />
      <Highlight groupByKey={groupByKey} selectedKey={selectedKey} docked={docked} />
      <HoverPopup byId={byId} groupByKey={groupByKey} compact={docked} />
      <DockCamera docked={docked} matchBounds={matchBounds} firstBounds={bounds} />
      {/* Above the map's own canvas, which comes later in the page. The small map of the
          table view has no room for them: a zone is drawn on the big one. */}
      {!docked && (
        <div className="pointer-events-none absolute top-2.5 left-2.5 z-10 flex flex-col items-start gap-2 max-md:right-2.5">
          {searchArea.features.length > 0 && (
            <p className="rounded-md bg-background px-2 py-1 text-xs text-muted-foreground shadow-overlay">
              {en.map.searchArea}
            </p>
          )}
          <ZoneControls zone={zone} onZone={onZone} />
        </div>
      )}
    </MapView>
  );
}
