// Milestone 5 walking skeleton: proves login, the paged load, the rates view and one signed
// cover against the real database. The map, list and table views replace it from milestone 7.
import { useState } from 'react';
import { useApi } from '@/api';
import { ApiError, type ApiErrorCode } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { useCoverUrl } from '@/data/coverUrls';
import { useActiveListings } from '@/data/listings';
import { useRates } from '@/data/rates';
import type { ListingRow } from '@/data/schema';
import { en } from '@/i18n/en';
import { formatArea, formatDate, formatInteger, formatPrice, formatRate } from '@/lib/format';

const PREVIEW_ROWS = 50;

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

  if (listings.isPending) {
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

  const { rows, dropped } = listings.data;
  const preview = rows.slice(0, PREVIEW_ROWS);
  const withCover = rows.find((row) => row.cover_path !== null) ?? null;
  return (
    <>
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
      {withCover && <Cover listing={withCover} />}
      <PreviewTable rows={preview} />
    </>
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

function PreviewTable({ rows }: { rows: ListingRow[] }) {
  const { columns, missing } = en.shell;
  return (
    <table className="w-full max-w-5xl border-collapse text-left text-sm tabular-nums">
      <caption className="pb-2 text-left text-muted-foreground">
        {en.shell.firstRows(formatInteger(rows.length))}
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
              {row.url ? (
                <a href={row.url} target="_blank" rel="noreferrer" className="underline">
                  {row.title ?? row.id}
                </a>
              ) : (
                (row.title ?? row.id)
              )}
            </td>
            <td className="py-1.5 pr-4 text-right">
              {row.price !== null && row.currency !== null
                ? formatPrice(row.price, row.currency)
                : missing}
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
  );
}
