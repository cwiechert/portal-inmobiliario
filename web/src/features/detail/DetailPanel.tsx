import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';
import { CoverImage } from '@/components/CoverImage';
import { isNew } from '@/components/listingText';
import { useRates } from '@/data/rates';
import type { ListingRow, Rates } from '@/data/schema';
import { type LocationGroup, locationKey } from '@/domain/locations';
import { displayPrice } from '@/domain/price';
import { membersByPrice, neighboursOf } from '@/domain/selection';
import { en } from '@/i18n/en';
import { formatArea, formatDate, formatInteger, formatPerM2, formatRate } from '@/lib/format';
import { useUrlState } from '@/state/urlState';
import { iconButton, PanelHeader } from './PanelHeader';

type Props = {
  /** The listing in the URL (`?id=`). */
  id: string;
  /** Set when the listing was opened from its building's list (`?loc=`). */
  loc: string | null;
  /** Every listing of the results, in their order: what Previous and Next walk through. */
  resultIds: readonly string[];
  byId: ReadonlyMap<string, ListingRow>;
  groupByKey: ReadonlyMap<string, LocationGroup>;
};

/** One listing in full. Drawn at once from the row already loaded; nothing else is fetched. */
export function DetailPanel({ id, loc, resultIds, byId, groupByKey }: Props) {
  const { select } = useUrlState();
  const rates = useRates();
  const listing = byId.get(id);
  const close = () => select({ id: null, loc: null });

  if (!listing) {
    return (
      <>
        <PanelHeader onClose={close} />
        <p className="px-4 py-3 text-sm wrap-anywhere text-muted-foreground">
          {en.panel.notActive(id)}
        </p>
      </>
    );
  }

  // Opened from a building: Previous and Next stay inside it, in the order its list shows.
  const building = loc === null ? undefined : groupByKey.get(loc);
  const ids = building ? membersByPrice(building, byId).map((row) => row.id) : resultIds;
  const neighbours = neighboursOf(ids, id);
  const previous = neighbours?.previous ?? null;
  const next = neighbours?.next ?? null;
  const here = groupByKey.get(locationKey(listing.lat, listing.lon))?.ids.length ?? 1;
  const title = listing.title ?? listing.id;
  const price = displayPrice(listing);

  return (
    <>
      <PanelHeader onClose={close}>
        {building && (
          <button
            type="button"
            onClick={() => select({ id: null, loc })}
            className="inline-flex items-center gap-1 rounded-md border py-1.5 pr-3 pl-1.5 font-medium tabular-nums hover:bg-accent"
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            {en.panel.backToLocation(formatInteger(building.ids.length))}
          </button>
        )}
        {neighbours && (
          <div className="ml-auto flex items-center gap-2">
            <span aria-live="polite" className="tabular-nums text-muted-foreground">
              {en.panel.position(
                formatInteger(neighbours.position),
                formatInteger(neighbours.total),
              )}
            </span>
            <button
              type="button"
              aria-disabled={previous === null}
              onClick={() => previous !== null && select({ id: previous, loc })}
              aria-label={en.panel.previousListing}
              className={iconButton}
            >
              <ChevronLeft aria-hidden="true" className="size-4" />
            </button>
            <button
              type="button"
              aria-disabled={next === null}
              onClick={() => next !== null && select({ id: next, loc })}
              aria-label={en.panel.nextListing}
              className={iconButton}
            >
              <ChevronRight aria-hidden="true" className="size-4" />
            </button>
          </div>
        )}
      </PanelHeader>

      {/* A new box per listing: Next shows the next one from its top, with its own picture. */}
      <div
        key={listing.id}
        className="flex min-h-0 flex-1 flex-col gap-4 px-4 py-4 text-sm md:overflow-y-auto"
      >
        <CoverImage
          path={listing.cover_path}
          alt={en.shell.coverOf(title)}
          className="aspect-[16/10] w-full"
        />

        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-mono text-xs text-muted-foreground">{listing.id}</span>
            {listing.url && <NewTabLink href={listing.url}>{en.panel.openOnPortal}</NewTabLink>}
          </p>
        </div>

        <div className="flex flex-col gap-1 tabular-nums">
          <p>
            <span className="text-2xl font-semibold">{price.main ?? en.shell.missing}</span>{' '}
            <span className="text-muted-foreground">{en.listing.perMonth}</span>
          </p>
          {price.original !== null && (
            <p className="text-muted-foreground">
              {en.listing.publishedAt(price.original)}
              {rateNote(listing, rates.data)}
            </p>
          )}
          {(isNew(listing) || listing.furnished === true) && (
            <p className="flex flex-wrap gap-2 pt-1 text-xs">
              {isNew(listing) && <Badge>{en.listing.isNew}</Badge>}
              {listing.furnished === true && <Badge>{en.listing.furnished}</Badge>}
            </p>
          )}
        </div>

        <Facts listing={listing} />

        {here > 1 && !building && (
          <button
            type="button"
            onClick={() => select({ id: null, loc: locationKey(listing.lat, listing.lon) })}
            className="inline-flex items-center gap-1 self-start rounded-md border py-1.5 pr-1.5 pl-3 font-medium tabular-nums hover:bg-accent"
          >
            {en.panel.listingsHere(formatInteger(here))}
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        )}

        <p className="mt-auto flex flex-wrap gap-x-3 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
          <span className="font-mono">
            {listing.lat.toFixed(6)}, {listing.lon.toFixed(6)}
          </span>
          <NewTabLink
            href={`https://www.google.com/maps/search/?api=1&query=${listing.lat},${listing.lon}`}
          >
            {en.panel.googleMaps}
          </NewTabLink>
        </p>
      </div>
    </>
  );
}

/** ` · UF of 04-12-2026: $41.467,45`, the rate behind the price in pesos. */
function rateNote(listing: ListingRow, rates: Rates | undefined): string {
  if (!rates) {
    return '';
  }
  const [unit, date, value] =
    listing.currency === 'CLF'
      ? ['UF', rates.uf_date, rates.uf_clp]
      : ['US$', rates.usd_date, rates.usd_clp];
  if (date === null || value === null) {
    return '';
  }
  return ` · ${en.listing.rate(unit, formatDate(date), formatRate(value))}`;
}

/** A link that leaves the app, marked as such for the eye and for a screen reader. */
function NewTabLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-medium underline"
    >
      {children}
      <ExternalLink aria-hidden="true" className="size-3.5" />
      <span className="sr-only">{en.panel.newTab}</span>
    </a>
  );
}

function Badge({ children }: { children: string }) {
  return <span className="rounded border px-1.5 py-px font-medium">{children}</span>;
}

function Facts({ listing }: { listing: ListingRow }) {
  const { facts, listedSource } = en.listing;
  const { missing } = en.shell;
  const area = (value: number | null) => (value === null ? missing : formatArea(value));
  const count = (value: number | null) => (value === null ? missing : formatInteger(value));
  const listed =
    listing.listed_date === null || listing.listed_date_source === 'unknown'
      ? en.listing.seenSince(formatDate(listing.first_seen_at))
      : `${formatDate(listing.listed_date)} (${listedSource[listing.listed_date_source]})`;

  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 tabular-nums">
      <Fact label={facts.bedrooms}>{count(listing.bedrooms)}</Fact>
      <Fact label={facts.bathrooms}>{count(listing.bathrooms)}</Fact>
      <Fact label={facts.usefulArea}>{area(listing.useful_area_m2)}</Fact>
      <Fact label={facts.totalArea}>{area(listing.total_area_m2)}</Fact>
      <Fact label={facts.perM2}>
        {listing.price_clp_per_m2 === null ? missing : formatPerM2(listing.price_clp_per_m2)}
      </Fact>
      <Fact label={facts.daysOnMarket}>
        {listing.days_on_market === null
          ? en.listing.atLeastDays(formatInteger(listing.min_days_on_market))
          : formatInteger(listing.days_on_market)}
      </Fact>
      <Fact label={facts.listed}>{listed}</Fact>
      <Fact label={facts.lastSeen}>
        {listing.last_seen_at === null ? missing : formatDate(listing.last_seen_at)}
      </Fact>
    </dl>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
