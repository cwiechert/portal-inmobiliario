// The signed-in app: a header, the filters, the map, and next to it the panel with the results
// or with the selected listing. The table view (`?v=table`, design 4.7) shows the results as a
// table instead, with the same map small at the top of the right column and what is open under
// it. Below 768 px it is the phone layout (design 5.5, amendment 17): the map or the list, one
// at a time, and an open listing or building over the whole screen.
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
import { useApi } from '@/api';
import { ApiError, type ApiErrorCode } from '@/api/types';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { useSession } from '@/auth/AuthProvider';
import { MarkerDot } from '@/components/MarkerDot';
import { Button } from '@/components/ui/button';
import { Toaster } from '@/components/ui/sonner';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { CoverUrlsProvider } from '@/data/coverUrls';
import { useActiveListings, useMarkedListings } from '@/data/listings';
import { useRates } from '@/data/rates';
import type { ListingRow, SearchArea } from '@/data/schema';
import { useSearchArea } from '@/data/searchArea';
import { type UserStateMap, useUserState } from '@/data/userState';
import { applyFilters, countDiscarded, countOutliers, viewBase } from '@/domain/filters';
import { type Bounds, boundsOf, groupByLocation, toLocationCollection } from '@/domain/locations';
import { keptIds } from '@/domain/marks';
import { areaBounds, toAreaOutline, unionBounds } from '@/domain/searchArea';
import { membersByPrice, selectedLocationKey } from '@/domain/selection';
import { sortListings } from '@/domain/sort';
import { SidePanel } from '@/features/detail/SidePanel';
import { FilterBar } from '@/features/filters/FilterBar';
import { setCurrentMap } from '@/features/map/mapInstance';
import { ExportMarksButton } from '@/features/marks/ExportMarksButton';
import { MarksProvider } from '@/features/marks/MarksProvider';
import { PhoneBar } from '@/features/phone/PhoneBar';
import { PhoneMapCard } from '@/features/phone/PhoneMapCard';
import { ListingsTable } from '@/features/table/ListingsTable';
import { en } from '@/i18n/en';
import { formatCompactPrice, formatInteger, formatRate } from '@/lib/format';
import { useIsPhone } from '@/lib/useIsPhone';
import { useUiStore } from '@/state/uiStore';
import { useUrlState, VIEWS } from '@/state/urlState';

// MapLibre is large: it is downloaded only after sign-in, when there are listings to show.
const ListingsMap = lazy(() =>
  import('@/features/map/ListingsMap').then((module) => ({ default: module.ListingsMap })),
);

function errorCode(error: unknown): ApiErrorCode {
  return error instanceof ApiError ? error.code : 'unknown';
}

/** The messages on a phone: above the bar under the map (44 px), 16 px clear of it. */
const PHONE_MESSAGES = { bottom: 60 };

/**
 * The width of a message on a computer: Sonner's 356 px, or what the left column has, which
 * is the window less the panel (420 px) and the 24 px Sonner keeps from the edge, on both
 * sides of the message.
 */
const MESSAGES_WIDTH = { '--width': 'min(356px, calc(100vw - 468px))' } as CSSProperties;

export function AppShell() {
  const session = useSession();
  const api = useApi();
  const [signOutError, setSignOutError] = useState<ApiErrorCode | null>(null);
  const { id, loc } = useUrlState();
  // On a phone an open listing or building covers the whole screen, this header included.
  // Only once there are listings: while they load, or if they do not, nothing covers it.
  const phone = useIsPhone();
  const loaded = useListingsLoaded();
  const covered = phone && loaded && (id !== null || loc !== null);

  // AuthProvider clears the cached data once the session is gone. supabase-js removes the local
  // session before it calls the server, so an error here only shows if this page is still up.
  async function handleSignOut() {
    try {
      await api.signOut();
    } catch (error) {
      setSignOutError(errorCode(error));
    }
  }

  return (
    // The page itself never scrolls: the lists and the panels do, each in its own box.
    <div className="flex h-dvh flex-col">
      {/* One line from 768 px. Narrower, the rates go below the name and the sign-out button.
          The band is petrol: the keyboard focus is drawn in paper on it, since copper would
          not show. */}
      <header
        inert={covered}
        className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-0.5 bg-primary px-4 py-1 text-primary-foreground [--ring:var(--paper)] md:min-h-11 md:py-0"
      >
        <h1 className="flex items-center gap-2 text-md font-semibold tracking-tight">
          <MarkerDot className="border-primary-foreground" />
          {en.app.name}
        </h1>
        {/* The phone has its own choice, between the map and the list, in the bar below. */}
        {!phone && <ViewToggle />}
        <RatesLine />
        <div className="order-2 ml-auto flex items-center gap-3 text-xs md:order-3">
          <span className="hidden text-primary-soft lg:inline">
            {en.shell.signedInAs} {session.email}
          </span>
          {/* Not on a phone, whose band has no room for it. */}
          {/* With nothing to export yet it is fainter, in the paper of the band and not in ink. */}
          {loaded && !phone && (
            <ExportMarksButton className="border-primary-foreground/40 bg-transparent hover:bg-primary-foreground/15 hover:text-primary-foreground aria-disabled:border-primary-foreground/25 aria-disabled:text-primary-foreground/60" />
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSignOut}
            className="border-primary-foreground/40 bg-transparent hover:bg-primary-foreground/15 hover:text-primary-foreground"
          >
            {en.shell.signOut}
          </Button>
        </div>
        {signOutError && (
          <p role="alert" className="order-4 w-full pb-2 text-sm font-medium">
            {en.errors[signOutError]}
          </p>
        )}
      </header>
      <main className="flex min-h-0 flex-1 flex-col">
        <Listings />
      </main>
      {/* The messages about the marks ("Undo", "Retry"), at the foot of the screen and at its
          left: on a computer that is over the map or the table, and no wider than that column
          leaves room for, so the panel where a note is being written stays clear. On a phone
          they are above the bar under the map that leads to the list, over the width of the
          screen (Sonner's own phone layout ends at 600 px, the app's at 768: in between they
          keep their width, `offset`). Outside everything an open listing makes inert on a
          phone, and above it. */}
      <Toaster
        position="bottom-left"
        offset={phone ? PHONE_MESSAGES : undefined}
        mobileOffset={PHONE_MESSAGES}
        style={phone ? undefined : MESSAGES_WIDTH}
      />
    </div>
  );
}

/**
 * The big map with the list, or the table with the small map: the `v` of the URL, and each
 * change a step of the history. On the petrol band the chosen one is paper with petrol text.
 */
function ViewToggle() {
  const { v, setView } = useUrlState();
  const item =
    'border-primary-foreground/40 px-3 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground data-[state=on]:border-primary-foreground data-[state=on]:bg-primary-foreground data-[state=on]:text-primary';
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      spacing={0}
      aria-label={en.shell.view}
      value={v}
      onValueChange={(next) => {
        // A click on the view already showing would leave none chosen: it changes nothing.
        const view = VIEWS.find((option) => option === next);
        if (view && view !== v) {
          setView(view);
        }
      }}
    >
      <ToggleGroupItem value="map" className={item}>
        {en.shell.viewMap}
      </ToggleGroupItem>
      <ToggleGroupItem value="table" className={item}>
        {en.shell.viewTable}
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

function RatesLine() {
  const rates = useRates();
  // The line is there before the rates arrive, so nothing moves when they do.
  const value = (rate: number | null | undefined) => (
    <span className="font-medium text-primary-foreground">
      {rate == null ? en.shell.missing : formatRate(rate)}
    </span>
  );
  const uf = rates.data?.uf_clp;
  const usd = rates.data?.usd_clp;
  return (
    <p className="order-3 w-full text-xs tabular-nums text-primary-soft md:order-2 md:w-auto">
      {en.shell.ufToday} {value(uf)} · {en.shell.usdToday} {value(usd)}
    </p>
  );
}

/**
 * The favourites and the listings with a note that are not among the active ones: the ids to
 * load besides those. An id that was asked for stays in the list while the app is open, so a
 * listing the user has just unmarked can still be read, and marked again.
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

/** What `Listings` waits for before it shows the map and the panel. */
function useListingsData() {
  const listings = useActiveListings();
  // Asked for together with the listings, so the map can frame both from its first draw. If it
  // cannot be read, the map simply has no outline.
  const searchArea = useSearchArea();
  // The marks decide which listings show (a discarded one does not), so they come first too.
  const marks = useUserState();
  const marked = useMarkedListings(useKeptIds(listings.data?.rows, marks.data));
  // The searched area and the listings kept after the portal dropped them are waited for by
  // the first view only; if they cannot be read, the app works without them. Once the view has
  // shown, they join a screen that stays: the first favourite the portal dropped, marked on
  // another device, or the area read again after it failed. Both are pending again then, and
  // waiting would take the map, the list and what is open away to build them anew.
  const shown = useRef(false);
  const pending =
    listings.isPending ||
    marks.isPending ||
    (!shown.current &&
      (searchArea.isPending || (marked.isPending && marked.fetchStatus !== 'idle')));
  shown.current = !pending && !listings.isLoadingError && !marks.isLoadingError;
  return { listings, searchArea, marks, marked, pending };
}

/** True once `Listings` shows the map and the panel, and no longer a message. */
function useListingsLoaded(): boolean {
  const { listings, marks, pending } = useListingsData();
  return !pending && !listings.isLoadingError && !marks.isLoadingError;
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

function Listings() {
  const { listings, searchArea, marks, marked, pending } = useListingsData();

  // `pending` says it all; the two named again tell the compiler which data is there below.
  if (pending || listings.isPending || marks.isPending) {
    return (
      <p
        role="status"
        className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground"
      >
        {en.shell.loadingListings}
      </p>
    );
  }
  // Only what could not be read at all. The marks are read again each time the window gets the
  // focus back: when that fails, the ones read before stay, and so does the screen.
  if (listings.isLoadingError || marks.isLoadingError) {
    const failed = listings.isLoadingError ? listings : marks;
    return (
      <div
        role="alert"
        className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm"
      >
        <p className="text-destructive">{en.errors[errorCode(failed.error)]}</p>
        <Button type="button" variant="outline" onClick={() => failed.refetch()}>
          {en.shell.retry}
        </Button>
      </div>
    );
  }

  return (
    <ListingsView
      rows={listings.data.rows}
      kept={marked.data ?? NO_ROWS}
      marks={marks.data}
      dropped={listings.data.dropped}
      loadedAt={listings.dataUpdatedAt}
      searchArea={searchArea.data ?? null}
    />
  );
}

function priceLabel(lowestPriceClp: number, count: number): string {
  const price = formatCompactPrice(lowestPriceClp, 'clp');
  return count > 1 ? en.map.from(price) : price;
}

function ListingsView(props: {
  /** The active listings. */
  rows: ListingRow[];
  /** The favourites and the listings with a note that the portal no longer lists. */
  kept: ListingRow[];
  /** What the user made of the listings. */
  marks: UserStateMap;
  dropped: number;
  /** When the listings arrived (a timestamp), so their covers are checked once per load. */
  loadedAt: number;
  searchArea: SearchArea | null;
}) {
  const { rows, kept, marks, dropped, loadedAt, searchArea } = props;
  const { id, loc, v, sort, filters, select, setFilters, setView } = useUrlState();
  const phone = useIsPhone();
  const tapped = useUiStore((state) => state.tapped);
  const open = id !== null || loc !== null;
  // Derived once per load: every listing that is loaded, whatever the filters say. The first
  // view of the map frames the active ones.
  const { loaded, byId, dataBounds } = useMemo(() => {
    const every = kept.length === 0 ? rows : [...rows, ...kept];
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
  // The listings the filters keep. The map, the list and the panels all show these and no other:
  // a marker counts the matching listings of its building.
  const matching = useMemo(() => applyFilters(loaded, filters, marks), [loaded, filters, marks]);
  const { groupByKey, locations, matchBox } = useMemo(() => {
    const groups = groupByLocation(matching);
    return {
      groupByKey: new Map(groups.map((group) => [group.key, group])),
      locations: toLocationCollection(groups, byId, priceLabel, marks),
      matchBox: boundsOf(groups),
    };
  }, [matching, byId, marks]);
  // What the small map of the table view keeps in sight.
  const matchBounds = useSameBounds(matchBox);
  // In the order of the list, which Previous and Next of the detail panel follow too.
  const visible = useMemo(() => sortListings(matching, sort), [matching, sort]);
  const { outliers, discarded } = useMemo(
    () => ({
      outliers: countOutliers(loaded, filters, marks),
      discarded: countDiscarded(loaded, filters, marks),
    }),
    [loaded, filters, marks],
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
  // Nor does it outlive this view (the session ends, or the listings fail to load again).
  useEffect(() => () => useUiStore.getState().setTapped(null), []);
  // The phone shows the map or the list, and an open listing or building covers either.
  const mapHidden = phone && v !== 'map';
  // A computer's table view: the table on the left, the map small above what is open. The map
  // is the same element in both views (it only changes cell), so it is never made again.
  const docked = !phone && v === 'table';

  return (
    <CoverUrlsProvider rows={loaded} loadedAt={loadedAt}>
      <MarksProvider marks={marks} byId={byId}>
        {phone ? (
          <div inert={open} className="shrink-0">
            <PhoneBar rows={loaded} marks={marks} total={total} shown={matching.length} />
          </div>
        ) : (
          <FilterBar rows={loaded} marks={marks} total={total} shown={matching.length} />
        )}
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
                  onClick={() => setView('table')}
                  className="w-full justify-between rounded-none px-4 tabular-nums"
                >
                  <span className="truncate font-semibold">
                    {en.results.count(
                      formatInteger(matching.length),
                      formatInteger(total),
                      filters.mine ?? 'none',
                    )}
                  </span>
                  <span className="flex items-center gap-1 font-normal text-foreground-soft">
                    {en.phone.seeList}
                    <ChevronRight aria-hidden="true" />
                  </span>
                </Button>
              </div>
            )}
          </section>
          <SidePanel
            rows={visible}
            total={total}
            outliers={outliers}
            discarded={discarded}
            dropped={dropped}
            byId={byId}
            groupByKey={groupByKey}
            allGroupByKey={allGroupByKey}
            tableView={docked}
          />
        </div>
      </MarksProvider>
    </CoverUrlsProvider>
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
