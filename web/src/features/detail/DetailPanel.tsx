import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';
import { HeatDot } from '@/components/HeatDot';
import { KindTags, PriceCutTag } from '@/components/KindTags';
import { notSeenLine } from '@/components/listingText';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useListingPage } from '@/data/listingPage';
import { useRates } from '@/data/rates';
import type { ListingRow, Rates } from '@/data/schema';
import { isNew } from '@/domain/filters';
import { type LocationGroup, locationKey } from '@/domain/locations';
import { displayPrice, perM2Of, perM2Text } from '@/domain/price';
import { priceCutOf } from '@/domain/priceHistory';
import { qualityFlags } from '@/domain/quality';
import { membersByPrice, neighboursOf } from '@/domain/selection';
import { shownSpecs, totalAreaText } from '@/domain/specs';
import { CompareButton } from '@/features/compare/CompareButton';
import { MarkButtons } from '@/features/marks/MarkButtons';
import { NoteEditor } from '@/features/marks/NoteEditor';
import { en } from '@/i18n/en';
import { formatArea, formatDate, formatInteger, formatRate } from '@/lib/format';
import { useIsPhone } from '@/lib/useIsPhone';
import { useUrlState } from '@/state/urlState';
import { Gallery } from './Gallery';
import { PanelHeader } from './PanelHeader';
import { PriceHistory } from './PriceHistory';

type Props = {
  /** The listing in the URL (`?id=`). */
  id: string;
  /** Set when the listing was opened from its building's list (`?loc=`). */
  loc: string | null;
  /** The listings the filters keep, in their order: what Previous and Next walk through. */
  resultIds: readonly string[];
  /** Every loaded listing, so one that stopped matching the filters can still be read. */
  byId: ReadonlyMap<string, ListingRow>;
  /** The locations of the listings the filters keep. */
  groupByKey: ReadonlyMap<string, LocationGroup>;
};

/**
 * One listing in full. Drawn at once from the row already loaded; what its own page gave (the
 * rest of its pictures and its specifications) follows, when that page was read.
 */
export function DetailPanel({ id, loc, resultIds, byId, groupByKey }: Props) {
  const { op, select } = useUrlState();
  const rates = useRates();
  const phone = useIsPhone();
  const listing = byId.get(id);
  const close = () => select({ id: null, loc: null });

  if (!listing) {
    return (
      <>
        <PanelHeader onClose={close} />
        <p className="px-4 py-3 text-sm wrap-anywhere text-muted-foreground">
          {en.panel.notActive(id, op)}
        </p>
      </>
    );
  }

  // Opened from a building: Previous and Next stay inside it, in the order its list shows.
  const building = loc === null ? undefined : groupByKey.get(loc);
  const ids = building ? membersByPrice(building, byId).map((row) => row.id) : resultIds;
  // Null for a listing the filters no longer keep: it has no place among the results.
  const neighbours = neighboursOf(ids, id);
  const inResults = resultIds.includes(id);
  const flags = qualityFlags(listing);
  const previous = neighbours?.previous ?? null;
  const next = neighbours?.next ?? null;
  const here = groupByKey.get(locationKey(listing.lat, listing.lon))?.ids.length ?? 1;
  const title = listing.title ?? listing.id;
  const price = displayPrice(listing);
  const notSeen = notSeenLine(listing, 'full');

  return (
    <>
      <PanelHeader onClose={close}>
        {building && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => select({ id: null, loc })}
            className="min-w-0 shrink tabular-nums"
          >
            <ChevronLeft aria-hidden="true" data-icon="inline-start" />
            <span className="truncate">
              {en.panel.backToLocation(formatInteger(building.ids.length))}
            </span>
          </Button>
        )}
        {neighbours && (
          <div className="ml-auto flex shrink-0 items-center gap-2 max-md:gap-1">
            <span
              aria-live="polite"
              className="text-xs tabular-nums text-foreground-soft max-md:px-1"
            >
              {en.panel.position(
                formatInteger(neighbours.position),
                formatInteger(neighbours.total),
              )}
            </span>
            {/* `aria-disabled`: the button pressed on the last listing keeps the focus. */}
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-disabled={previous === null}
              onClick={() => previous !== null && select({ id: previous, loc })}
              aria-label={en.panel.previousListing}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-disabled={next === null}
              onClick={() => next !== null && select({ id: next, loc })}
              aria-label={en.panel.nextListing}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        )}
      </PanelHeader>
      {/* What the user makes of it, always in sight: the rest of the panel scrolls under it. */}
      <div className="flex shrink-0 items-center gap-2 border-b px-4 py-2 max-md:px-2 max-md:py-1">
        <MarkButtons id={listing.id} look="labelled" />
        {/* The phone has no comparison yet. */}
        {!phone && <CompareButton listing={listing} look="labelled" />}
      </div>

      {/* A new box per listing: Next shows the next one from its top, its pictures at its cover.
          `relative`: the text of a link that only a screen reader gets is placed out of the
          flow, and without it that text would lie outside this box and make the page scroll.
          The scrollbar has its room from the start: one that came with the specifications
          would narrow the pictures, and what is under them would move. */}
      <div
        key={listing.id}
        className="relative flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4 text-sm [scrollbar-gutter:stable]"
      >
        {!inResults && (
          <p role="status" className="rounded-md bg-muted px-3 py-2 text-foreground-soft">
            {en.panel.notInResults}
          </p>
        )}
        <Gallery listing={listing} />

        <div className="flex flex-col gap-1">
          <h2 className="text-md font-semibold tracking-tight text-balance">{title}</h2>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="font-mono text-muted-foreground">{listing.id}</span>
            {listing.url && <NewTabLink href={listing.url}>{en.panel.openOnPortal}</NewTabLink>}
          </p>
        </div>

        <div className="flex flex-col gap-1 tabular-nums">
          <p>
            {price.lowest && <span className="text-muted-foreground">{`${en.listing.from} `}</span>}
            <span className="text-2xl font-semibold tracking-tight">
              {price.main ?? en.shell.missing}
            </span>
            {listing.operation === 'rent' && (
              <span className="text-muted-foreground">{` ${en.listing.perMonth}`}</span>
            )}
          </p>
          {/* What a rent is made of. Nothing without a rate: it is the published rent. */}
          {price.rent !== null && (
            <p className="text-foreground-soft">
              {price.fee !== null
                ? en.listing.rentPlusFee(price.rent, price.fee)
                : price.feeUnread
                  ? en.listing.noFeeRead
                  : en.listing.noFeeAdded}
            </p>
          )}
          {/* The rate says where the figure that was not published comes from. */}
          {(price.published !== null || price.inPesos !== null) && (
            <p className="text-xs text-muted-foreground">
              {price.published === null ? price.inPesos : en.listing.publishedAt(price.published)}
              {rateNote(listing, rates.data)}
            </p>
          )}
          {(notSeen !== null ||
            listing.property_type === 'house' ||
            listing.is_project ||
            priceCutOf(listing) !== null ||
            isNew(listing) ||
            listing.furnished === true ||
            flags.length > 0) && (
            <p className="flex flex-wrap gap-1 pt-1">
              {notSeen !== null && <Badge variant="outline">{notSeen}</Badge>}
              <KindTags listing={listing} />
              <PriceCutTag listing={listing} />
              {isNew(listing) && <Badge variant="fresh">{en.listing.isNew}</Badge>}
              {listing.furnished === true && (
                <Badge variant="furnished">{en.listing.furnished}</Badge>
              )}
              {flags.length > 0 && <Badge variant="outline">{en.quality.badge}</Badge>}
            </p>
          )}
          {flags.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {en.quality.why(flags.map((flag) => en.quality.reasons[flag]).join(', '))}
            </p>
          )}
        </div>

        <Facts listing={listing} />

        {here > 1 && !building && (
          <Button
            type="button"
            variant="outline"
            onClick={() => select({ id: null, loc: locationKey(listing.lat, listing.lon) })}
            className="self-start tabular-nums"
          >
            {en.panel.listingsHere(formatInteger(here))}
            <ChevronRight aria-hidden="true" data-icon="inline-end" />
          </Button>
        )}

        <PriceHistory listing={listing} />

        {/* A new editor per listing: Previous and Next keep this panel, and what was typed for
            one listing is saved for that one as its editor goes. */}
        <NoteEditor key={listing.id} id={listing.id} />

        {/* Under what can be pressed or typed in: it comes after the rest, and is long. */}
        <Specs listing={listing} />

        <p className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-2 font-mono">
            <HeatDot perM2={perM2Of(listing)} listed={listing.delisted_at === null} marker />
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

/** ` · UF of 04-12-2026: $41.467,45`, the rate between the published price and the other one. */
function rateNote(listing: ListingRow, rates: Rates | undefined): string {
  if (!rates) {
    return '';
  }
  const [unit, date, value] =
    listing.currency === 'CLF' || listing.operation === 'sale'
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
      className="inline-flex items-center gap-1 rounded-sm font-medium text-primary underline decoration-primary/40 underline-offset-[3px] hover:decoration-primary max-md:min-h-11"
    >
      {children}
      <ExternalLink aria-hidden="true" className="size-3" />
      <span className="sr-only">{en.panel.newTab}</span>
    </a>
  );
}

/**
 * The figures of a listing. For a house the area is the built one, and its land is what its own
 * page states, which comes a moment after the rest (`Gallery` asks for the same page).
 */
function Facts({ listing }: { listing: ListingRow }) {
  const page = useListingPage(listing);
  const { facts, listedSource } = en.listing;
  const { missing } = en.shell;
  const area = (value: number | null) => (value === null ? missing : formatArea(value));
  const count = (value: number | null) => (value === null ? missing : formatInteger(value));
  const totalArea = totalAreaText(page.data?.specs ?? [], listing.total_area_m2) ?? missing;
  const listed =
    listing.listed_date === null || listing.listed_date_source === 'unknown'
      ? en.listing.seenSince(formatDate(listing.first_seen_at))
      : `${formatDate(listing.listed_date)} (${listedSource[listing.listed_date_source]})`;

  return (
    <dl className="flex flex-col border-y tabular-nums [&>div+div]:border-t">
      <Fact label={facts.bedrooms}>{count(listing.bedrooms)}</Fact>
      <Fact label={facts.bathrooms}>{count(listing.bathrooms)}</Fact>
      {listing.property_type === 'house' ? (
        <>
          <Fact label={facts.builtArea}>{area(listing.area_m2)}</Fact>
          <Fact label={facts.land}>{totalArea}</Fact>
        </>
      ) : (
        <>
          <Fact label={facts.usefulArea}>{area(listing.useful_area_m2)}</Fact>
          <Fact label={facts.totalArea}>{totalArea}</Fact>
        </>
      )}
      <Fact label={facts.perM2}>
        {perM2Of(listing) === null ? (
          missing
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <HeatDot perM2={perM2Of(listing)} listed={listing.delisted_at === null} />
            {perM2Text(listing)}
          </span>
        )}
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
      {listing.price_change_count === 0 && !listing.is_project && (
        <Fact label={facts.priceChange}>
          {en.listing.noChangeSince(formatDate(listing.first_seen_at))}
        </Fact>
      )}
    </dl>
  );
}

/** One ruled line of the sheet: the label in the faint ink, the value at the right edge. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

/**
 * What the listing's own page states, once it has answered (`Gallery` asks for the same page):
 * its names and its texts as they are, in Spanish like the titles, in the page's order. They
 * are written by whoever published the listing, and are drawn as the text they are. A text can
 * be long and in one piece (a link): it breaks wherever it has to, and takes no room from its
 * name, which keeps its words whole on up to two thirds of the line.
 */
function Specs({ listing }: { listing: ListingRow }) {
  const page = useListingPage(listing);
  const specs = shownSpecs(page.data?.specs ?? [], listing.common_expenses_clp !== null);
  if (specs.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="font-semibold tracking-tight">{en.listing.specs}</h3>
      <dl lang="es" className="flex flex-col border-y tabular-nums [&>div+div]:border-t">
        {specs.map(([name, text]) => (
          <div key={name} className="flex items-baseline justify-between gap-4 py-1.5">
            <dt className="max-w-2/3 wrap-break-word text-muted-foreground">{name}</dt>
            <dd className="text-right font-medium wrap-anywhere">
              {text === '' ? en.shell.missing : text}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
