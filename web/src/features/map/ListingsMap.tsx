import * as maplibregl from 'maplibre-gl';
import { use, useEffect, useMemo, useRef, useState } from 'react';
import {
  Layer,
  type MapLayerMouseEvent,
  type MapProps,
  Map as MapView,
  NavigationControl,
  Source,
} from 'react-map-gl/maplibre';
import { HeatLegend } from '@/components/HeatLegend';
import type { ListingRow } from '@/data/schema';
import type { LetterPoints } from '@/domain/compare';
import type { Bounds, LocationCollection, LocationGroup } from '@/domain/locations';
import type { AreaOutline } from '@/domain/searchArea';
import { corner, type Zone } from '@/domain/zone';
import { en } from '@/i18n/en';
import { useIsPhone } from '@/lib/useIsPhone';
import { finishDraft, useUiStore } from '@/state/uiStore';
import { loadBaseStyle } from './baseStyle';
import { CompareLetters } from './CompareLetters';
import { DockCamera } from './DockCamera';
import { Highlight } from './Highlight';
import { HoverPopup } from './HoverPopup';
import {
  DEFAULT_BOUNDS,
  FIRST_VIEW_PADDING,
  HIT_LAYER,
  LOCATIONS_SOURCE,
  locationLayers,
  markerSize,
  SEARCH_AREA_SOURCE,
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
  /** True where nothing else on screen says what the colours of the markers are. */
  legend: boolean;
  /** The letters of the listings picked to be compared. */
  letters: LetterPoints;
};

/** Asked for once, as the code of the map arrives; the map is made when it is here. */
const baseStyle = loadBaseStyle();

const INTERACTIVE_LAYERS = [HIT_LAYER];
/** A click this close to a corner of the zone being drawn counts as a click on it. */
const CORNER_REACH_PX = 12;
/**
 * On a phone a tap that misses every marker goes to the nearest one whose centre is this
 * close: with it a marker is a target 44 px across, like every other control there.
 */
const TAP_REACH_PX = 22;

/**
 * The location a pointer at `point` means, of the markers given, or null without any within
 * `reach` of it. The hit circles are larger than the markers, so those of close buildings
 * overlap, and the map lists the one drawn last first: the one meant is the nearest.
 */
function pick(
  map: maplibregl.Map,
  point: maplibregl.Point,
  features: readonly maplibregl.MapGeoJSONFeature[],
  reach = Number.POSITIVE_INFINITY,
): string | null {
  let key: string | null = null;
  let nearest = reach;
  for (const { geometry, properties } of features) {
    const centre = (geometry as { coordinates: [number, number] }).coordinates;
    const distance = map.project(centre).dist(point);
    if (distance <= nearest) {
      nearest = distance;
      key = String(properties.key);
    }
  }
  return key;
}

/** What a finger meant by a tap at `point` that is on no marker. */
function withinReach(map: maplibregl.Map, point: maplibregl.Point, layers: string[]) {
  const around: [maplibregl.PointLike, maplibregl.PointLike] = [
    [point.x - TAP_REACH_PX, point.y - TAP_REACH_PX],
    [point.x + TAP_REACH_PX, point.y + TAP_REACH_PX],
  ];
  return pick(map, point, map.queryRenderedFeatures(around, { layers }), TAP_REACH_PX);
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
  const { zone, onZone, docked, matchBounds, legend, letters } = props;
  const mapStyle = use(baseStyle);
  const size = markerSize(locations.features.length);
  const layers = useMemo(() => locationLayers(size), [size]);
  const [failed, setFailed] = useState(false);
  const [cursor, setCursor] = useState('');
  const phone = useIsPhone();
  // Changes only when a drawing starts or ends, so the map does not redraw per corner.
  const drawing = useUiStore((state) => state.draft !== null);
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
    } else {
      // A single tile, icon or font of the base map.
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
    const targets = INTERACTIVE_LAYERS.filter((id) => map.getLayer(id));
    const key = pick(map, event.point, map.queryRenderedFeatures(event.point, { layers: targets }));
    // A finger is blunter than a pointer, and a marker is smaller than a fingertip.
    onLocationClick(key ?? (phone ? withinReach(map, event.point, targets) : null));
  };

  // A mouse move brings the features under it, so they are current. A tap on a touch screen also
  // arrives as a mouse move, but a finger does not hover.
  const handleMouseMove = (event: MapLayerMouseEvent) => {
    // While a zone is being drawn, the markers are only a background.
    if (useUiStore.getState().draft || !window.matchMedia('(hover: hover)').matches) {
      return;
    }
    const key = pick(event.target, event.point, event.features ?? []);
    if (key !== null) {
      useUiStore.getState().setHover({ locKey: key, listingId: null, source: 'map' });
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
      <Source id={LOCATIONS_SOURCE} type="geojson" data={locations} promoteId="key">
        {layers.map((layer) => (
          <Layer key={layer.id} {...layer} />
        ))}
      </Source>
      <ZoneLayer zone={zone} />
      <Highlight locations={locations} size={size} selectedKey={selectedKey} docked={docked} />
      <CompareLetters points={letters} />
      <HoverPopup byId={byId} groupByKey={groupByKey} compact={docked} />
      <DockCamera docked={docked} matchBounds={matchBounds} firstBounds={bounds} />
      {/* Above the map's own canvas, which comes later in the page. The small map of the
          table view has no room for them: a zone is drawn on the big one. */}
      {!docked && (
        <div className="pointer-events-none absolute top-2.5 left-2.5 z-10 flex flex-col items-start gap-2 max-md:right-2.5">
          <ZoneControls zone={zone} onZone={onZone} />
          {legend && <HeatLegend className="rounded-md bg-background px-2 py-1 shadow-overlay" />}
          {searchArea.features.length > 0 && (
            <p className="rounded-md bg-background px-2 py-1 text-xs text-muted-foreground shadow-overlay">
              {en.map.searchArea}
            </p>
          )}
        </div>
      )}
    </MapView>
  );
}
