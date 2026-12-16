// The signed-in app: the filters in a column at the left, a bar at the top, and under it the map
// next to the panel with the results or with the selected listing. The table view (`?v=table`,
// design 4.7) shows the results as a table instead, with the same map small at the top of the
// right column and what is open under it. Where there is no room for the column, the filters
// open over the page (`FilterSheet`). Below 768 px it is the phone layout (design 5.5,
// amendment 17): the map, the list or the analysis, one at a time, and an open listing or
// building over the whole screen. All of it shows the rents or the sales, one mode at a time
// (`?op=`, listing-kinds-design.md section 5). The look is design amendment 25.
import type { UseQueryResult } from '@tanstack/react-query';
import { cn } from 'cn';
import { ChevronRight } from 'lucide-react';
import {
  type CSSProperties,
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { type ApiErrorCode, errorCodeOf } from '@/api/types';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { SkipLink } from '@/app/SkipLink';
import { type Reload, StateNotice } from '@/app/StateNotice';
import { FILTER_COLUMN_PX, FilterColumn, TopBar } from '@/app/TopBar';
import { HeatScaleProvider } from '@/components/HeatDot';
import { Button } from '@/components/ui/button';
import { Toaster, type ToasterProps } from '@/components/ui/sonner';
import { useActiveListings, useMarkedListings } from '@/data/listings';
import { useRates } from '@/data/rates';
import type { ListingRow, Operation, SearchArea } from '@/data/schema';
import { useSearchArea } from '@/data/searchArea';
import { type UserStateMap, useUserState } from '@/data/userState';
import { heatScale } from '@/domain/colorScale';
import { letterPoints } from '@/domain/compare';
import {
  applyFilters,
  countDiscarded,
  countOutliers,
  inOwnMoney,
  viewBase,
} from '@/domain/filters';
import { type Bounds, boundsOf, groupByLocation, toLocationCollection } from '@/domain/locations';
import { keptIds, loadedRows } from '@/domain/marks';
import { formatAmount } from '@/domain/price';
import { areaBounds, toAreaOutline, unionBounds } from '@/domain/searchArea';
import { membersByPrice, selectedLocationKey } from '@/domain/selection';
import { sortListings } from '@/domain/sort';
import { AnalysisPanel } from '@/features/analysis/AnalysisPanel';
import { CompareDialog } from '@/features/compare/CompareDialog';
import { COMPARE_TRAY_PX, CompareTray } from '@/features/compare/CompareTray';
import { SidePanel } from '@/features/detail/SidePanel';
import { FilterControls } from '@/features/filters/FilterControls';
import { FilterSheet, FiltersLabel } from '@/features/filters/FilterSheet';
import {
  CountText,
  emptyViewText,
  LoadedSoFar,
  ResultsCount,
  type Waiting,
} from '@/features/list/resultsParts';
import { setCurrentMap } from '@/features/map/mapInstance';
import { MarksProvider } from '@/features/marks/MarksProvider';
import { PhoneBar } from '@/features/phone/PhoneBar';
import { PhoneMapCard } from '@/features/phone/PhoneMapCard';
import { ListingsTable } from '@/features/table/ListingsTable';
import { en } from '@/i18n/en';
import { formatCompactClp, formatInteger } from '@/lib/format';
import { useColumnFits, useIsPhone } from '@/lib/useIsPhone';
import { useCompareStore } from '@/state/compareStore';
import { useUiStore } from '@/state/uiStore';
import { useUrlState } from '@/state/urlState';

// MapLibre is large: it is downloaded only after sign-in, when there are listings to show.
const ListingsMap = lazy(() =>
  import('@/features/map/ListingsMap').then((module) => ({ default: module.ListingsMap })),
);

/** The messages on a phone: above the bar under the map (44 px), 16 px clear of it. */
const PHONE_MESSAGES = { bottom: 60 };
/** And with listings picked, whose bar is under that one. */
const PHONE_MESSAGES_OVER_PICKS = { bottom: PHONE_MESSAGES.bottom + COMPARE_TRAY_PX };

/** The room Sonner keeps between a message and the edges of the window. */
const MESSAGES_EDGE = 24;

/** Where the filters are a sheet over the page: above the buttons at its foot (57 px). */
const MESSAGES_OVER_SHEET = { bottom: 72 };

/**
 * The width of a message on a computer: Sonner's 356 px, or what the map or the table has, which
 * is the window less the panel (420 px) and that room on both sides of the message. (Where the
 * column of the filters shows, the window is wide enough for the 356.)
 */
const MESSAGES_WIDTH = { '--width': 'min(356px, calc(100vw - 468px))' } as CSSProperties;

/** Where `ListingsView` puts what it has for the parts of the page around it. */
type Slots = {
  /** The column of the filters; null while it does not show. */
  column: HTMLElement | null;
  /** The bar at the top; null on a phone. */
  bar: HTMLElement | null;
};

export function AppShell() {
  const { op, v, id, loc } = useUrlState();
  // On a phone an open listing or building covers the whole screen, the bar included. Only once
  // the listings of the mode are there: while they load, or if they do not, nothing covers it,
  // and the other mode can be chosen.
  const phone = useIsPhone();
  const { ready } = useListingsData();
  const covered = phone && ready && (id !== null || loc !== null);
  const columnHidden = useUiStore((state) => state.columnHidden);
  const columnFits = useColumnFits(v);
  const column = columnFits && !columnHidden;
  const [columnSlot, setColumnSlot] = useState<HTMLElement | null>(null);
  const [barSlot, setBarSlot] = useState<HTMLElement | null>(null);
  const slots = useMemo(() => ({ column: columnSlot, bar: barSlot }), [columnSlot, barSlot]);

  // The bar of the picked listings takes the foot of the page, under the map or the table.
  const hasPicks = useCompareStore((state) => state.picked[op].length > 0) && ready;
  const phoneMessages = hasPicks ? PHONE_MESSAGES_OVER_PICKS : PHONE_MESSAGES;
  let offset: ToasterProps['offset'];
  if (phone) {
    offset = phoneMessages;
  } else if (hasPicks) {
    offset = {
      left: column ? FILTER_COLUMN_PX + MESSAGES_EDGE : MESSAGES_EDGE,
      bottom: COMPARE_TRAY_PX + MESSAGES_EDGE,
    };
  } else if (column) {
    offset = { left: FILTER_COLUMN_PX + MESSAGES_EDGE, bottom: MESSAGES_EDGE };
  } else if (!columnFits) {
    offset = MESSAGES_OVER_SHEET;
  }

  return (
    // The page itself never scrolls: the filters, the lists and the panels do, each in its own
    // box.
    <div className="flex h-dvh">
      <SkipLink inert={covered} />
      {column && <FilterColumn slot={setColumnSlot} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar phone={phone} column={column} inert={covered} slot={setBarSlot} />
        <main className="flex min-h-0 flex-1 flex-col">
          <Listings slots={slots} />
        </main>
      </div>
      {/* The messages about the marks ("Undo", "Retry"), at the foot of the screen and at its
          left: on a computer that is over the map or the table, and no wider than that column
          leaves room for, so the filters and the panel where a note is being written stay
          clear. On a phone they are above the bar under the map that leads to the list, over
          the width of the screen (Sonner's own phone layout ends at 600 px, the app's at 768:
          in between they keep their width, `offset`). Outside everything an open listing makes
          inert on a phone, and above it. */}
      <Toaster
        position="bottom-left"
        offset={offset}
        mobileOffset={phoneMessages}
        style={phone ? undefined : MESSAGES_WIDTH}
      />
    </div>
  );
}

/**
 * The favourites and the listings with a note that are not among the active ones of a mode: the
 * ids to load besides those. An id that was asked for stays in the list while the app is open,
 * so a listing the user has just unmarked can still be read, and marked again. Without `rows`
 * (the mode is not on screen, or not loaded yet) the list stays as it is.
 */
function useKeptIds(rows: readonly ListingRow[] | undefined, marks: UserStateMap | undefined) {
  const asked = useRef<readonly string[]>([]);
  return useMemo(() => {
    if (rows && marks) {
      const active = new Set(rows.map((row) => row.id));
      const ids = new Set(asked.current);
      for (const id of keptIds(marks)) {
        if (!active.has(id)) {
          ids.add(id);
        }
      }
      if (ids.size !== asked.current.length) {
        asked.current = [...ids].sort();
      }
    }
    return asked.current;
  }, [rows, marks]);
}

/**
 * Why a reading has given nothing: the code of its error, or null while it is on its way (or
 * done). Without a connection a reading does not fail: it waits for one (`paused`), and goes on
 * by itself when it is back. To the user that is a reading that could not be made.
 */
function whyNotRead(query: UseQueryResult): ApiErrorCode | null {
  if (query.isLoadingError) {
    return errorCodeOf(query.error);
  }
  return query.isPending && query.fetchStatus === 'paused' ? 'network' : null;
}

/**
 * What `Listings` shows, and what it waits for. Before anything else a message: that the
 * listings are loading, or what could not be read. Once a mode has shown (`started`), the map
 * and the panel stay, also while the listings of the other mode are not there (`ready` is
 * false then).
 */
function useListingsData() {
  const { op } = useUrlState();
  const listings = useActiveListings(op);
  // Asked for together with the listings, so the map can frame both from its first draw. If it
  // cannot be read, the map simply has no outline.
  const searchArea = useSearchArea();
  // The marks decide which listings show (a discarded one does not), so they come first too.
  const marks = useUserState();
  // Those of each mode have a list of ids and a reading of their own: the ones read for the
  // rents stay as they are while the sales are on screen.
  const rows = listings.data?.rows;
  const rentIds = useKeptIds(op === 'rent' ? rows : undefined, marks.data);
  const saleIds = useKeptIds(op === 'sale' ? rows : undefined, marks.data);
  const keptRents = useMarkedListings(rentIds, 'rent');
  const keptSales = useMarkedListings(saleIds, 'sale');
  const kept = op === 'rent' ? keptRents : keptSales;

  // The searched area is waited for by the first view only, and the listings kept after the
  // portal dropped them by the first view of each mode; if they cannot be read, the app works
  // without them. Once a mode has shown, they join a screen that stays: the first favourite the
  // portal dropped, marked on another device, or the area read again after it failed. Both are
  // pending again then, and waiting would take the map, the list and what is open away to
  // build them anew.
  const shown = useRef(new Set<Operation>());
  const first = shown.current.size === 0;
  const keptPending = kept.isPending && kept.fetchStatus === 'fetching' && !shown.current.has(op);
  const areaPending = first && searchArea.isPending && searchArea.fetchStatus === 'fetching';
  const noMarks = whyNotRead(marks);
  const notLoaded = whyNotRead(listings);
  const pending =
    (marks.isPending && noMarks === null) ||
    (first && ((listings.isPending && notLoaded === null) || keptPending || areaPending));
  // Only what could not be read at all. The marks are read again each time the window gets the
  // focus back, and the listings when they are old: when that fails, what was read before
  // stays, and so does the screen.
  let failed: { code: ApiErrorCode; retry: () => void } | null = null;
  if (!pending && noMarks !== null) {
    failed = { code: noMarks, retry: () => void marks.refetch() };
  } else if (!pending && first && notLoaded !== null) {
    failed = { code: notLoaded, retry: () => void listings.refetch() };
  }
  const started = !pending && failed === null;
  const ready = started && !listings.isPending && !listings.isLoadingError && !keptPending;
  if (ready) {
    shown.current.add(op);
  }
  return { listings, searchArea, marks, kept, failed, started, ready, notLoaded };
}

/**
 * The same array while the box is the same. The small map of the table view is framed again
 * when this changes, which a listing that only got a mark must not cause.
 */
function useSameBounds(bounds: Bounds | null): Bounds | null {
  const west = bounds?.[0][0];
  const south = bounds?.[0][1];
  const east = bounds?.[1][0];
  const north = bounds?.[1][1];
  return useMemo(
    () =>
      west === undefined || south === undefined || east === undefined || north === undefined
        ? null
        : [
            [west, south],
            [east, north],
          ],
    [west, south, east, north],
  );
}

const NO_ROWS: ListingRow[] = [];
const NO_PICKS: readonly string[] = [];

function Listings({ slots }: { slots: Slots }) {
  const { op } = useUrlState();
  const { listings, searchArea, marks, kept, failed, started, ready, notLoaded } =
    useListingsData();

  if (failed !== null) {
    return (
      <div
        role="alert"
        className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm"
      >
        <p className="text-destructive">{en.errors[failed.code]}</p>
        <Button type="button" variant="outline" onClick={failed.retry}>
          {en.shell.retry}
        </Button>
      </div>
    );
  }
  // `started` says it all; the marks named again tell the compiler that they are there below.
  if (!started || marks.data === undefined) {
    return (
      <p
        role="status"
        className="flex flex-1 items-center justify-center p-6 text-sm tabular-nums text-muted-foreground"
      >
        {en.shell.loadingListings(op)}
        {/* Not for a screen reader, which would say every page that arrives. */}
        <span aria-hidden="true" className="whitespace-pre">
          <LoadedSoFar operation={op} />
        </span>
      </p>
    );
  }

  let waiting: Waiting | null = null;
  if (!ready) {
    waiting =
      notLoaded === null
        ? { failed: null }
        : { failed: notLoaded, retry: () => void listings.refetch() };
  }
  return (
    <ListingsView
      slots={slots}
      // The same arrays while they wait: nothing is drawn again for a page that arrives.
      rows={(ready && listings.data?.rows) || NO_ROWS}
      kept={(ready && kept.data) || NO_ROWS}
      marks={marks.data}
      dropped={ready ? (listings.data?.dropped ?? 0) : 0}
      reload={{ run: () => void listings.refetch(), running: listings.isFetching }}
      searchArea={searchArea.data ?? null}
      waiting={waiting}
    />
  );
}

/** The price under a marker of each mode: `$1,9M`, `UF 11.165`. */
const PRICE_LABEL = {
  rent: (price: number, isLowest: boolean) => lowestLabel(formatCompactClp(price), isLowest),
  sale: (price: number, isLowest: boolean) => lowestLabel(formatAmount(price, 'sale'), isLowest),
};

function lowestLabel(price: string, isLowest: boolean): string {
  return isLowest ? en.map.from(price) : price;
}

function ListingsView(props: {
  slots: Slots;
  /** The active listings of the mode. */
  rows: ListingRow[];
  /** The favourites and the listings with a note that the portal no longer lists. */
  kept: ListingRow[];
  /** What the user made of the listings. */
  marks: UserStateMap;
  dropped: number;
  reload: Reload;
  searchArea: SearchArea | null;
  /** Set while the listings of the mode are not there: `rows` and `kept` are empty then. */
  waiting: Waiting | null;
}) {
  const { slots, rows, kept, marks, dropped, reload, searchArea, waiting } = props;
  const { op, v, phoneView, sort, filters, compared, ...address } = useUrlState();
  const { select, setFilters, setPhoneView } = address;
  // What the address says is open shows once the listings are there: until then nothing could
  // tell whether it is among them.
  const id = waiting === null ? address.id : null;
  const loc = waiting === null ? address.loc : null;
  const phone = useIsPhone();
  const columnFits = useColumnFits(v);
  const tapped = useUiStore((state) => state.tapped);
  const open = id !== null || loc !== null;
  // Derived once per load: every listing that is loaded, whatever the filters say. The first
  // view of the map frames the active ones.
  const { loaded, byId, dataBounds } = useMemo(() => {
    const every = loadedRows(rows, kept);
    return {
      loaded: every,
      byId: new Map(every.map((row) => [row.id, row])),
      dataBounds: boundsOf(groupByLocation(rows)),
    };
  }, [rows, kept]);
  // What the view of the marks is about, before the other filters: the count is "of" these,
  // and a building says how many of them it holds.
  const { total, allGroupByKey } = useMemo(() => {
    const base = viewBase(loaded, marks, filters.mine);
    const groups = groupByLocation(base);
    return {
      total: base.length,
      allGroupByKey: new Map(groups.map((group) => [group.key, group])),
    };
  }, [loaded, marks, filters.mine]);
  // The colours of the price per m², on the map, the bars of its filter and the rows. They are
  // of every listing of the mode (of its apartments or of its houses while those are chosen),
  // whatever the other filters, so a listing keeps its colour while the rest change.
  const scale = useMemo(() => heatScale(loaded, filters.type), [loaded, filters.type]);
  // The filters as the checks read them: a price set in the other money is taken back to the
  // mode's own at the UF of today.
  const ufClp = useRates().data?.uf_clp ?? null;
  const own = useMemo(() => inOwnMoney(filters, op, ufClp), [filters, op, ufClp]);
  // The listings the filters keep. The map, the list and the panels all show these and no other:
  // a marker counts the matching listings of its building.
  const matching = useMemo(() => applyFilters(loaded, own, marks), [loaded, own, marks]);
  const { groupByKey, locations, matchBox } = useMemo(() => {
    const groups = groupByLocation(matching);
    return {
      groupByKey: new Map(groups.map((group) => [group.key, group])),
      locations: toLocationCollection(groups, byId, PRICE_LABEL[op], marks, scale),
      matchBox: boundsOf(groups),
    };
  }, [matching, byId, op, marks, scale]);
  // What the small map of the table view keeps in sight.
  const matchBounds = useSameBounds(matchBox);
  // In the order of the list, which Previous and Next of the detail panel follow too.
  const visible = useMemo(() => sortListings(matching, sort), [matching, sort]);
  const { outliers, discarded } = useMemo(
    () => ({
      outliers: countOutliers(loaded, own, marks),
      discarded: countDiscarded(loaded, own, marks),
    }),
    [loaded, own, marks],
  );
  const outline = useMemo(() => toAreaOutline(searchArea), [searchArea]);
  // The first view shows the whole searched area and every listing; filters do not move the
  // big map.
  const bounds = useMemo(
    () => unionBounds(dataBounds, searchArea && areaBounds(searchArea)),
    [dataBounds, searchArea],
  );

  // One listing at the point opens it; several open the list of that location.
  const openLocation = (key: string) => {
    const group = groupByKey.get(key);
    const [only] = group?.ids ?? [];
    if (group?.ids.length === 1 && only !== undefined) {
      select({ id: only, loc: null });
    } else if (group) {
      select({ id: null, loc: key });
    }
  };
  // On a phone a tap on a marker shows its card, and the card opens it; a tap anywhere else on
  // the map takes the card away.
  const handleLocationClick = (key: string | null) => {
    if (phone) {
      useUiStore.getState().setTapped(key);
    } else if (key !== null) {
      openLocation(key);
    }
  };
  const tappedGroup = phone && tapped !== null ? groupByKey.get(tapped) : undefined;
  // Only the phone layout has a card, and only for a marker that is on the map: one that the
  // filters take away loses its card for good, so it cannot come back on its own later.
  useEffect(() => {
    if (tapped !== null && !tappedGroup) {
      useUiStore.getState().setTapped(null);
    }
  }, [tapped, tappedGroup]);
  // Nor does it outlive this view (the session ends), or the mode it was opened in: where a
  // rent and a sale share a place it would turn into the card of a listing nobody tapped.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the change of mode is what it is for
  useEffect(() => () => useUiStore.getState().setTapped(null), [op]);
  // The listings picked to be compared. An address that names some (a link, a reload, a step of
  // the history) is what was picked, and so is what is left of an open comparison.
  const picks = useCompareStore((state) => state.picked[op]);
  const picked = waiting !== null ? NO_PICKS : picks;
  const comparing = waiting !== null ? NO_PICKS : compared;
  useEffect(() => {
    if (comparing.length > 0) {
      useCompareStore.getState().setPicked(op, comparing);
    }
  }, [comparing, op]);
  const letters = useMemo(() => letterPoints(picked.map((pick) => byId.get(pick))), [picked, byId]);
  // The phone shows the map, the list or the analysis; an open listing or building covers it.
  const mapHidden = phone && phoneView !== 'map';
  // A computer's table view: the table on the left, the map small above what is open. The map
  // is the same element in both views (it only changes cell), so it is never made again.
  const docked = !phone && v === 'table';
  const failure = waiting !== null && waiting.failed !== null ? waiting : null;
  // What a screen reader hears when the results change: how many there are, or what is there
  // instead.
  let said =
    emptyViewText(total, filters.mine, op) ??
    en.filters.matching(formatInteger(matching.length), formatInteger(total));
  if (waiting !== null) {
    said =
      waiting.failed === null
        ? en.shell.loadingListings(op)
        : `${en.shell.listingsNotLoaded(op)}. ${en.errors[waiting.failed]}`;
  }
  // What the colours are: the filters say it where their column shows, with the bars of the
  // price per m² in them. There is nothing to say of a mode without listings.
  const legend = slots.column === null && scale !== null;
  const filterData = { rows: loaded, marks, scale, ready: waiting === null };
  const filterSheet = <FilterSheet {...filterData} shown={matching.length} />;

  return (
    <MarksProvider marks={marks} byId={byId} id={id} loc={loc}>
      <HeatScaleProvider value={scale}>
        <p aria-live="polite" data-results-said className="sr-only">
          {said}
        </p>
        {slots.column && createPortal(<FilterControls {...filterData} />, slots.column)}
        {slots.bar &&
          createPortal(
            <>
              {columnFits ? <ColumnButton /> : filterSheet}
              <ResultsCount shown={matching.length} total={total} waiting={waiting} />
            </>,
            slots.bar,
          )}
        <div inert={phone && open} className="shrink-0">
          {waiting === null && <StateNotice rows={rows} reload={reload} />}
          {phone && <PhoneBar>{filterSheet}</PhoneBar>}
        </div>
        {/* From 768 px a grid of two columns, the right one 420 px. Map view: the map, and the
          panel next to it. Table view: the table over both rows of the left column; on the
          right the map in a row 320 px high, and the panel under it. */}
        <div
          className={cn(
            'relative flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[minmax(0,1fr)_420px]',
            // The map's row gives way in a window too low for it (a phone on its side).
            docked ? 'md:grid-rows-[min(320px,50%)_minmax(0,1fr)]' : 'md:grid-rows-[minmax(0,1fr)]',
          )}
        >
          {docked && (
            <ListingsTable
              rows={visible}
              total={total}
              outliers={outliers}
              discarded={discarded}
              dropped={dropped}
              waiting={waiting}
              id={id}
              legend={legend}
            />
          )}
          {/* A hidden map keeps its size and its place, so it is as it was when it shows again.
            `isolate`: MapLibre's controls have a z-index, which must not lift them over the
            list that covers the map. In a low window (`low:`) the column of the table view
            has no room for the small map and for what is open: that covers the map then, as
            it does on a phone (`SidePanel` takes both rows). The credits go with the map by
            a rule of their own: once unfolded, MapLibre's stylesheet sets their visibility
            itself, and they would stay, over the listing (`!`: that sheet is unlayered). */}
          <section
            aria-label={en.map.label}
            inert={mapHidden || (phone && open)}
            className={cn(
              'isolate flex flex-col overflow-hidden bg-muted max-md:absolute max-md:inset-0 md:row-start-1 md:min-h-0 md:min-w-0',
              docked ? 'md:col-start-2 md:border-b md:border-l' : 'md:col-start-1',
              mapHidden && 'invisible',
              docked && open && 'md:low:invisible md:low:[&_.maplibregl-ctrl-attrib]:invisible!',
            )}
          >
            <div className="relative min-h-0 flex-1">
              <div className="absolute inset-0">
                <MapArea>
                  <ListingsMap
                    locations={locations}
                    searchArea={outline}
                    bounds={bounds}
                    byId={byId}
                    groupByKey={groupByKey}
                    // On a phone what is open covers the map, or the list does: a map nobody
                    // sees stays where it was left.
                    selectedKey={phone ? null : selectedLocationKey({ id, loc }, byId)}
                    onLocationClick={handleLocationClick}
                    zone={filters.zone}
                    onZone={(zone) => setFilters({ zone })}
                    docked={docked}
                    matchBounds={matchBounds}
                    // The small map has no room for it: the table has it then.
                    legend={legend && !docked}
                    letters={letters}
                  />
                </MapArea>
              </div>
              {tappedGroup && (
                <PhoneMapCard
                  group={tappedGroup}
                  members={membersByPrice(tappedGroup, byId)}
                  onOpen={() => openLocation(tappedGroup.key)}
                  onHide={() => {
                    // The button that hides the card goes away with it.
                    document
                      .querySelector<HTMLElement>('[data-see-list]')
                      ?.focus({ preventScroll: true });
                    useUiStore.getState().setTapped(null);
                  }}
                />
              )}
            </div>
            {/* The count is the heading of the list, which the phone's map view does not show. */}
            {phone && (
              <div className="shrink-0 border-t bg-background">
                <Button
                  type="button"
                  variant="ghost"
                  // Where the focus goes when a panel closes over a map with no card, and when
                  // the card is hidden.
                  data-see-list
                  onClick={() => (failure !== null ? failure.retry() : setPhoneView('list'))}
                  className={cn(
                    'w-full justify-between rounded-none px-4 tabular-nums',
                    // Two or three lines: the text that says why.
                    failure !== null && 'h-auto gap-4 py-2 max-md:h-auto max-md:min-h-11',
                  )}
                >
                  <span className="flex min-w-0 flex-col items-start text-left leading-4">
                    <CountText shown={matching.length} total={total} waiting={waiting} />
                    {failure !== null && (
                      <span className="text-xs font-normal whitespace-normal text-foreground-soft">
                        {en.errors[failure.failed]}
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-1 font-normal text-foreground-soft">
                    {failure !== null ? (
                      en.shell.retry
                    ) : (
                      <>
                        {en.phone.seeList}
                        <ChevronRight aria-hidden="true" />
                      </>
                    )}
                  </span>
                </Button>
              </div>
            )}
          </section>
          <SidePanel
            id={id}
            loc={loc}
            rows={visible}
            total={total}
            outliers={outliers}
            discarded={discarded}
            dropped={dropped}
            waiting={waiting}
            byId={byId}
            groupByKey={groupByKey}
            allGroupByKey={allGroupByKey}
            tableView={docked}
            analysis={
              <AnalysisPanel
                rows={matching}
                loaded={loaded}
                filters={own}
                marks={marks}
                total={total}
                waiting={waiting}
                tableView={docked}
              />
            }
          />
        </div>
        {picked.length > 0 && <CompareTray picked={picked} byId={byId} />}
        <CompareDialog ids={comparing} byId={byId} />
      </HeatScaleProvider>
    </MarksProvider>
  );
}

/** Folds the column of the filters, to give its room to the map, and brings it back. */
function ColumnButton() {
  const hidden = useUiStore((state) => state.columnHidden);
  const toggle = useUiStore((state) => state.toggleColumn);
  return (
    <Button type="button" variant="outline" onClick={toggle} className="tabular-nums">
      {hidden ? <FiltersLabel /> : en.filters.hide}
    </Button>
  );
}

/**
 * The box of the map. If the map's code cannot be downloaded (connection lost, or a tab older
 * than the last deployment), only this area shows a message; the rest of the app keeps working.
 */
function MapArea({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary
      onError={() => setCurrentMap('failed')}
      fallback={
        <p
          role="alert"
          className="flex h-full items-center justify-center p-6 text-center text-sm text-foreground-soft"
        >
          {en.map.notLoaded}
        </p>
      }
    >
      <Suspense
        fallback={
          <p
            role="status"
            className="flex h-full items-center justify-center text-sm text-muted-foreground"
          >
            {en.map.loading}
          </p>
        }
      >
        {children}
      </Suspense>
    </ErrorBoundary>
  );
}
