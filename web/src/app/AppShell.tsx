// The signed-in app. Still a skeleton: the map (milestone 7) sits above a plain selection block
// and a paged table, which the side panel and the real table replace in milestones 8 and 12.
import { lazy, Suspense, useMemo, useState } from 'react';
import { useApi } from '@/api';
import { ApiError, type ApiErrorCode } from '@/api/types';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { useSession } from '@/auth/AuthProvider';
import { PriceText } from '@/components/PriceText';
import { useCoverUrl } from '@/data/coverUrls';
import { useActiveListings } from '@/data/listings';
import { useRates } from '@/data/rates';
import type { ListingRow, SearchArea } from '@/data/schema';
import { useSearchArea } from '@/data/searchArea';
import {
  boundsOf,
  groupByLocation,
  type LocationGroup,
  toLocationCollection,
} from '@/domain/locations';
import { areaBounds, toAreaOutline, unionBounds } from '@/domain/searchArea';
import { setCurrentMap } from '@/features/map/mapInstance';
import { en } from '@/i18n/en';
import {
  formatArea,
  formatCompactPrice,
  formatDate,
  formatInteger,
  formatRate,
} from '@/lib/format';
import { clampPage, LIST_PAGE_SIZE, useUrlState } from '@/state/urlState';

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
    <div className="flex min-h-svh flex-col">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b px-6 py-3">
        <h1 className="text-lg font-semibold">{en.app.name}</h1>
        <RatesLine />
        <div className="ml-auto flex items-center gap-3 text-sm">
          <span className="text-muted-foreground">
            {en.shell.signedInAs} {session.email}
          </span>
          <button
            type="button"
            onClick={handleSignOut}
            className="rounded-md border px-3 py-1.5 font-medium"
          >
            {en.shell.signOut}
          </button>
        </div>
        {signOutError && (
          <p role="alert" className="w-full text-sm text-destructive">
            {en.errors[signOutError]}
          </p>
        )}
      </header>
      <main className="flex flex-col gap-6 p-6">
        <Listings />
      </main>
    </div>
  );
}

function RatesLine() {
  const rates = useRates();
  if (!rates.data) {
    return null;
  }
  const { uf_clp: uf, usd_clp: usd } = rates.data;
  return (
    <p className="text-sm tabular-nums text-muted-foreground">
      {en.shell.ufToday} {uf === null ? en.shell.missing : formatRate(uf)} · {en.shell.usdToday}{' '}
      {usd === null ? en.shell.missing : formatRate(usd)}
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
      <p role="status" className="text-sm text-muted-foreground">
        {en.shell.loadingListings}
      </p>
    );
  }
  if (listings.isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2 text-sm">
        <p className="text-destructive">{en.errors[errorCode(listings.error)]}</p>
        <button
          type="button"
          onClick={() => listings.refetch()}
          className="rounded-md border px-3 py-1.5 font-medium"
        >
          {en.shell.retry}
        </button>
      </div>
    );
  }

  return (
    <ListingsView
      rows={listings.data.rows}
      dropped={listings.data.dropped}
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
  searchArea: SearchArea | null;
}) {
  const { rows, dropped, searchArea } = props;
  const { select } = useUrlState();
  // Derived once per load and shared by the map and the panels below.
  const { byId, groupByKey, locations, dataBounds } = useMemo(() => {
    const groups = groupByLocation(rows);
    const byId = new Map(rows.map((row) => [row.id, row]));
    return {
      byId,
      groupByKey: new Map(groups.map((group) => [group.key, group])),
      locations: toLocationCollection(groups, byId, priceLabel),
      dataBounds: boundsOf(groups),
    };
  }, [rows]);
  const outline = useMemo(() => toAreaOutline(searchArea), [searchArea]);
  // The first view shows the whole searched area and every listing.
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
    <>
      <section
        aria-label={en.map.label}
        className="relative h-[60svh] min-h-80 overflow-hidden rounded-md border bg-muted"
      >
        {/* If the map's code cannot be downloaded (connection lost, or a tab older than the last
            deployment), only this area shows a message; the rest of the app keeps working. */}
        <ErrorBoundary
          onError={() => setCurrentMap('failed')}
          fallback={
            <p
              role="alert"
              className="flex h-full items-center justify-center p-6 text-center text-sm"
            >
              {en.map.notLoaded}
            </p>
          }
        >
          <Suspense
            fallback={
              <p role="status" className="flex h-full items-center justify-center text-sm">
                {en.map.loading}
              </p>
            }
          >
            <ListingsMap
              locations={locations}
              searchArea={outline}
              bounds={bounds}
              onLocationClick={handleLocationClick}
            />
          </Suspense>
        </ErrorBoundary>
        {searchArea && (
          <p className="pointer-events-none absolute top-2 left-2 rounded bg-background/90 px-2 py-1 text-xs text-muted-foreground">
            {en.map.searchArea}
          </p>
        )}
      </section>
      <p className="text-sm tabular-nums">
        <strong className="font-semibold">
          {en.shell.activeListings(formatInteger(rows.length))}
        </strong>
        {dropped > 0 && (
          <span className="text-destructive">
            {' '}
            · {en.shell.droppedRows(formatInteger(dropped))}
          </span>
        )}
      </p>
      <Selected byId={byId} groupByKey={groupByKey} />
      <ListingsTable rows={rows} />
    </>
  );
}

/**
 * What the URL selects: one listing (`?id=`) or a location with several (`?loc=`), so a reload or
 * a copied link reopens it.
 */
function Selected(props: {
  byId: ReadonlyMap<string, ListingRow>;
  groupByKey: ReadonlyMap<string, LocationGroup>;
}) {
  const { id, loc, select } = useUrlState();
  if (id === null && loc === null) {
    return <p className="text-sm text-muted-foreground">{en.shell.selectHint}</p>;
  }
  if (id === null) {
    const members = (props.groupByKey.get(loc ?? '')?.ids ?? []).flatMap(
      (member) => props.byId.get(member) ?? [],
    );
    return (
      <section aria-label={en.shell.selected} className="flex flex-wrap items-start gap-4 text-sm">
        <div className="flex flex-col gap-1">
          <h2 className="font-semibold">{en.shell.listingsHere(formatInteger(members.length))}</h2>
          <ul className="flex flex-col gap-1">
            {members.map((member) => (
              <li key={member.id}>
                <button
                  type="button"
                  onClick={() => select({ id: member.id, loc })}
                  className="text-left underline"
                >
                  {member.title ?? member.id}
                  {' · '}
                  <PriceText listing={member} layout="inline" />
                </button>
              </li>
            ))}
          </ul>
        </div>
        <button
          type="button"
          onClick={() => select({ id: null, loc: null })}
          className="rounded-md border px-3 py-1.5 font-medium"
        >
          {en.shell.close}
        </button>
      </section>
    );
  }
  const listing = props.byId.get(id);
  return (
    <section aria-label={en.shell.selected} className="flex flex-wrap items-start gap-4">
      {listing ? (
        <>
          <Cover listing={listing} />
          <div className="flex flex-col gap-1 text-sm">
            <h2 className="font-semibold">{listing.title ?? listing.id}</h2>
            <p>
              <PriceText listing={listing} layout="inline" />
            </p>
            {listing.url && (
              <a href={listing.url} target="_blank" rel="noreferrer" className="underline">
                {en.shell.openOnPortal}
              </a>
            )}
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{en.shell.notActive(id)}</p>
      )}
      <button
        type="button"
        onClick={() => select({ id: null, loc: null })}
        className="rounded-md border px-3 py-1.5 text-sm font-medium"
      >
        {en.shell.close}
      </button>
    </section>
  );
}

function Cover({ listing }: { listing: ListingRow }) {
  const cover = useCoverUrl(listing.cover_path);
  const title = listing.title ?? listing.id;
  if (cover.isError) {
    return <p className="text-sm text-destructive">{en.errors[errorCode(cover.error)]}</p>;
  }
  if (cover.isPending) {
    return <div aria-hidden="true" className="aspect-[4/3] w-80 rounded-md bg-muted" />;
  }
  if (cover.data === null) {
    return (
      <div
        role="img"
        aria-label={en.shell.noCover}
        className="aspect-[4/3] w-80 rounded-md bg-muted"
      />
    );
  }
  return (
    <img
      src={cover.data}
      alt={en.shell.coverOf(title)}
      width={320}
      height={240}
      className="aspect-[4/3] w-80 rounded-md object-cover"
    />
  );
}

/** The listings, 100 per page; the page number lives in the URL (`?p=`). */
function ListingsTable({ rows: allRows }: { rows: ListingRow[] }) {
  const { columns, missing } = en.shell;
  const { id: selectedId, p, select, setPage } = useUrlState();
  const pages = Math.max(1, Math.ceil(allRows.length / LIST_PAGE_SIZE));
  const page = clampPage(p, allRows.length, LIST_PAGE_SIZE);
  const start = (page - 1) * LIST_PAGE_SIZE;
  const rows = allRows.slice(start, start + LIST_PAGE_SIZE);
  return (
    <div className="flex w-full max-w-5xl flex-col gap-3">
      <Pager page={page} pages={pages} onPage={setPage} />
      {/* On a narrow screen the table scrolls sideways inside this box, not the whole page. */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse whitespace-nowrap text-left text-sm tabular-nums">
          <caption className="pb-2 text-left text-muted-foreground">
            {en.shell.rowRange(
              formatInteger(rows.length === 0 ? 0 : start + 1),
              formatInteger(start + rows.length),
              formatInteger(allRows.length),
            )}
          </caption>
          <thead>
            <tr className="border-b">
              <th scope="col" className="py-2 pr-4 font-medium">
                {columns.listing}
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">
                {columns.price}
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">
                {columns.bedrooms}
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">
                {columns.bathrooms}
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">
                {columns.area}
              </th>
              <th scope="col" className="py-2 font-medium">
                {columns.listed}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="max-w-md truncate py-1.5 pr-4">
                  <button
                    type="button"
                    aria-pressed={row.id === selectedId}
                    onClick={() => select({ id: row.id, loc: null })}
                    className="max-w-full truncate text-left underline aria-pressed:font-semibold"
                  >
                    {row.title ?? row.id}
                  </button>
                </td>
                <td className="py-1.5 pr-4 text-right">
                  <PriceText listing={row} layout="stacked" />
                </td>
                <td className="py-1.5 pr-4 text-right">{row.bedrooms ?? missing}</td>
                <td className="py-1.5 pr-4 text-right">{row.bathrooms ?? missing}</td>
                <td className="py-1.5 pr-4 text-right">
                  {row.area_m2 !== null ? formatArea(row.area_m2) : missing}
                </td>
                <td className="py-1.5">
                  {row.listed_date !== null ? formatDate(row.listed_date) : missing}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Pager(props: { page: number; pages: number; onPage: (page: number) => void }) {
  const { page, pages, onPage } = props;
  const button = 'rounded-md border px-3 py-1.5 font-medium disabled:opacity-50';
  return (
    <nav aria-label={en.shell.pagination} className="flex items-center gap-3 text-sm">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        className={button}
      >
        {en.shell.previous}
      </button>
      <span className="tabular-nums" aria-live="polite">
        {en.shell.pageOf(formatInteger(page), formatInteger(pages))}
      </span>
      <button
        type="button"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
        className={button}
      >
        {en.shell.next}
      </button>
    </nav>
  );
}
