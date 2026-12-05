// The signed-in app: a header, the filters, the map, and next to it the panel with the results
// or with the selected listing. On a narrow screen the panel goes below the map and the page
// scrolls; the real phone layout is milestone 11.
import { lazy, Suspense, useMemo, useState } from 'react';
import { useApi } from '@/api';
import { ApiError, type ApiErrorCode } from '@/api/types';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { useSession } from '@/auth/AuthProvider';
import { MarkerDot } from '@/components/MarkerDot';
import { Button } from '@/components/ui/button';
import { CoverUrlsProvider } from '@/data/coverUrls';
import { useActiveListings } from '@/data/listings';
import { useRates } from '@/data/rates';
import type { ListingRow, SearchArea } from '@/data/schema';
import { useSearchArea } from '@/data/searchArea';
import { applyFilters, countOutliers } from '@/domain/filters';
import { boundsOf, groupByLocation, toLocationCollection } from '@/domain/locations';
import { areaBounds, toAreaOutline, unionBounds } from '@/domain/searchArea';
import { selectedLocationKey } from '@/domain/selection';
import { sortListings } from '@/domain/sort';
import { SidePanel } from '@/features/detail/SidePanel';
import { FilterBar } from '@/features/filters/FilterBar';
import { setCurrentMap } from '@/features/map/mapInstance';
import { en } from '@/i18n/en';
import { formatCompactPrice, formatRate } from '@/lib/format';
import { useUrlState } from '@/state/urlState';

// MapLibre is large: it is downloaded only after sign-in, when there are listings to show.
const ListingsMap = lazy(() =>
  import('@/features/map/ListingsMap').then((module) => ({ default: module.ListingsMap })),
);

function errorCode(error: unknown): ApiErrorCode {
  return error instanceof ApiError ? error.code : 'unknown';
}

export function AppShell() {
  const session = useSession();
  const api = useApi();
  const [signOutError, setSignOutError] = useState<ApiErrorCode | null>(null);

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
    <div className="flex min-h-svh flex-col md:h-svh">
      {/* One line from 768 px. Narrower, the rates go below the name and the sign-out button. */}
      <header className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b px-4 py-2 md:min-h-11 md:py-0">
        <h1 className="flex items-center gap-2 text-md font-semibold tracking-tight">
          <MarkerDot />
          {en.app.name}
        </h1>
        <RatesLine />
        <div className="order-2 ml-auto flex items-center gap-3 text-xs md:order-3">
          <span className="hidden text-muted-foreground lg:inline">
            {en.shell.signedInAs} {session.email}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={handleSignOut}>
            {en.shell.signOut}
          </Button>
        </div>
        {signOutError && (
          <p role="alert" className="order-4 w-full pb-2 text-sm text-destructive">
            {en.errors[signOutError]}
          </p>
        )}
      </header>
      <main className="flex flex-1 flex-col md:min-h-0">
        <Listings />
      </main>
    </div>
  );
}

function RatesLine() {
  const rates = useRates();
  // The line is there before the rates arrive, so nothing moves when they do.
  const value = (rate: number | null | undefined) => (
    <span className="font-medium text-foreground-soft">
      {rate == null ? en.shell.missing : formatRate(rate)}
    </span>
  );
  const uf = rates.data?.uf_clp;
  const usd = rates.data?.usd_clp;
  return (
    <p className="order-3 w-full text-xs tabular-nums text-muted-foreground md:order-2 md:w-auto">
      {en.shell.ufToday} {value(uf)} · {en.shell.usdToday} {value(usd)}
    </p>
  );
}

function Listings() {
  const listings = useActiveListings();
  // Asked for together with the listings, so the map can frame both from its first draw. If it
  // cannot be read, the map simply has no outline.
  const searchArea = useSearchArea();

  if (listings.isPending || searchArea.isPending) {
    return (
      <p
        role="status"
        className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground"
      >
        {en.shell.loadingListings}
      </p>
    );
  }
  if (listings.isError) {
    return (
      <div
        role="alert"
        className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm"
      >
        <p className="text-destructive">{en.errors[errorCode(listings.error)]}</p>
        <Button type="button" variant="outline" onClick={() => listings.refetch()}>
          {en.shell.retry}
        </Button>
      </div>
    );
  }

  return (
    <ListingsView
      rows={listings.data.rows}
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
  rows: ListingRow[];
  dropped: number;
  /** When the listings arrived (a timestamp), so their covers are checked once per load. */
  loadedAt: number;
  searchArea: SearchArea | null;
}) {
  const { rows, dropped, loadedAt, searchArea } = props;
  const { id, loc, sort, filters, select, setFilters } = useUrlState();
  // Derived once per load: every active listing, whatever the filters say.
  const { byId, allGroupByKey, dataBounds } = useMemo(() => {
    const groups = groupByLocation(rows);
    return {
      byId: new Map(rows.map((row) => [row.id, row])),
      allGroupByKey: new Map(groups.map((group) => [group.key, group])),
      dataBounds: boundsOf(groups),
    };
  }, [rows]);
  // The listings the filters keep. The map, the list and the panels all show these and no other:
  // a marker counts the matching listings of its building.
  const matching = useMemo(() => applyFilters(rows, filters), [rows, filters]);
  const { groupByKey, locations } = useMemo(() => {
    const groups = groupByLocation(matching);
    return {
      groupByKey: new Map(groups.map((group) => [group.key, group])),
      locations: toLocationCollection(groups, byId, priceLabel),
    };
  }, [matching, byId]);
  // In the order of the list, which Previous and Next of the detail panel follow too.
  const visible = useMemo(() => sortListings(matching, sort), [matching, sort]);
  const outliers = useMemo(() => countOutliers(rows, filters), [rows, filters]);
  const outline = useMemo(() => toAreaOutline(searchArea), [searchArea]);
  // The first view shows the whole searched area and every listing; filters do not move the map.
  const bounds = unionBounds(dataBounds, searchArea && areaBounds(searchArea));

  // One listing at the point opens it; several open the list of that location.
  const handleLocationClick = (key: string) => {
    const group = groupByKey.get(key);
    const [only] = group?.ids ?? [];
    if (group?.ids.length === 1 && only !== undefined) {
      select({ id: only, loc: null });
    } else if (group) {
      select({ id: null, loc: key });
    }
  };

  return (
    <CoverUrlsProvider rows={rows} loadedAt={loadedAt}>
      <FilterBar rows={rows} shown={matching.length} />
      <div className="flex flex-1 flex-col md:min-h-0 md:flex-row">
        <section
          aria-label={en.map.label}
          className="relative h-[55svh] min-h-80 overflow-hidden bg-muted md:h-auto md:min-h-0 md:flex-1"
        >
          {/* If the map's code cannot be downloaded (connection lost, or a tab older than the
              last deployment), only this area shows a message; the rest of the app keeps
              working. */}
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
              <ListingsMap
                locations={locations}
                searchArea={outline}
                bounds={bounds}
                byId={byId}
                groupByKey={groupByKey}
                selectedKey={selectedLocationKey({ id, loc }, byId)}
                onLocationClick={handleLocationClick}
                zone={filters.zone}
                onZone={(zone) => setFilters({ zone })}
              />
            </Suspense>
          </ErrorBoundary>
        </section>
        <SidePanel
          rows={visible}
          total={rows.length}
          outliers={outliers}
          dropped={dropped}
          byId={byId}
          groupByKey={groupByKey}
          allGroupByKey={allGroupByKey}
        />
      </div>
    </CoverUrlsProvider>
  );
}
