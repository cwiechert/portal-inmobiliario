import { cn } from 'cn';
import { X } from 'lucide-react';
import { type MouseEvent, type ReactNode, useRef } from 'react';
import { CoverImage } from '@/components/CoverImage';
import { HeatDot } from '@/components/HeatDot';
import { KindTags, PriceCutTag } from '@/components/KindTags';
import { notSeenLine } from '@/components/listingText';
import { NewTabLink } from '@/components/NewTabLink';
import { PriceText } from '@/components/PriceText';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { type PageSpecs, useListingPages } from '@/data/listingPage';
import type { ListingRow } from '@/data/schema';
import { bestOf, letterAt, specRows } from '@/domain/compare';
import { isNew } from '@/domain/filters';
import { boundsOf, groupByLocation, locationKey } from '@/domain/locations';
import { hasNote } from '@/domain/marks';
import { amountOf, perM2Of, perM2Text } from '@/domain/price';
import { stated, totalAreaText } from '@/domain/specs';
import { frameOnMap } from '@/features/map/mapInstance';
import { useMarks } from '@/features/marks/MarksProvider';
import { en } from '@/i18n/en';
import {
  formatArea,
  formatDateShort,
  formatDistance,
  formatInteger,
  formatPct,
} from '@/lib/format';
import { distanceM } from '@/lib/geo';
import { useIsPhone } from '@/lib/useIsPhone';
import { useCompareStore } from '@/state/compareStore';
import { useUiStore } from '@/state/uiStore';
import { useUrlState } from '@/state/urlState';
import { Letter } from './CompareButton';
import { focusCompareButton } from './CompareTray';

/**
 * What the pages state that the comparison says in rows of its own: from the listing's card, or
 * from its page where the card has nothing.
 */
const TOLD = ['Superficie total', 'Superficie útil', 'Dormitorios', 'Baños'];
const FURNISHED = 'Amoblado';

/** The width of the names of the rows and of a listing, in rem: under 14 they scroll sideways. */
const NAMES_REM = 10;
const LEAST_REM = 14;
const MOST_REM = 24;
/** On a phone, whose names are over the values: two listings fit on the narrowest. */
const PHONE_LEAST_REM = 10;

const CELL = 'border-b py-2 pr-3 pl-4 align-top wrap-anywhere max-md:pt-0.5';

type Column = {
  id: string;
  letter: string;
  /** Undefined for one that is not among the loaded listings: the portal dropped it. */
  listing: ListingRow | undefined;
  /** What its own page states. */
  page: PageSpecs;
};

type Props = {
  /** The listings of the address (`?cmp=`); none while no comparison is open. */
  ids: readonly string[];
  byId: ReadonlyMap<string, ListingRow>;
};

/**
 * The compared listings side by side, over the whole page. What is best of a figure is in bold
 * and says so in words. On a phone the name of each row is over its values, not next to them.
 */
export function CompareDialog({ ids, byId }: Props) {
  const { closeCompare } = useUrlState();
  // What it showed stays while it goes away.
  const shown = useRef(ids);
  if (ids.length > 0) {
    shown.current = ids;
  }
  /** True when it closes to open one of its listings, whose panel takes the focus then. */
  const opening = useRef(false);

  return (
    <Sheet open={ids.length > 0} onOpenChange={(open) => !open && closeCompare()}>
      <SheetContent
        side="full"
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!opening.current) {
            focusCompareButton();
          }
          opening.current = false;
        }}
      >
        <Comparison
          ids={shown.current}
          byId={byId}
          onOpen={() => {
            opening.current = true;
          }}
        />
      </SheetContent>
    </Sheet>
  );
}

function Comparison(
  props: Props & {
    /** One of the listings is about to be opened. */
    onOpen: () => void;
  },
) {
  const { ids, byId, onOpen } = props;
  const { op, setCompared, closeCompare, openFromCompare, showMapFromCompare } = useUrlState();
  const phone = useIsPhone();
  const pages = useListingPages(ids.map((id) => byId.get(id) ?? { id, page_read_at: null }));
  const columns = ids.flatMap((id, place): Column[] => {
    const page = pages[place];
    return page ? [{ id, letter: letterAt(place), listing: byId.get(id), page }] : [];
  });
  const listings = columns.flatMap(({ listing }) => listing ?? []);

  const remove = (event: MouseEvent<HTMLButtonElement>, id: string) => {
    const rest = ids.filter((other) => other !== id);
    if (rest.length === 0) {
      useCompareStore.getState().setPicked(op, []);
      closeCompare();
      return;
    }
    // The column goes away with its button: the focus goes to the next one, or the one before.
    const cell = event.currentTarget.closest('th');
    const other =
      cell?.nextElementSibling?.querySelector<HTMLElement>('[data-remove]') ??
      cell?.previousElementSibling?.querySelector<HTMLElement>('[data-remove]');
    other?.focus({ preventScroll: true });
    setCompared(rest);
  };

  const showOnMap = () => {
    const bounds = boundsOf(groupByLocation(listings));
    if (phone) {
      // The card of a marker would lie over what is asked for.
      useUiStore.getState().setTapped(null);
      showMapFromCompare();
    } else {
      closeCompare();
    }
    if (bounds) {
      frameOnMap(bounds);
    }
  };

  const names = phone ? 0 : NAMES_REM;
  const widest = names + MOST_REM * columns.length;
  const narrowest = names + (phone ? PHONE_LEAST_REM : LEAST_REM) * columns.length;
  const rows = (
    <>
      <CardRows
        columns={columns}
        onOpen={(id) => {
          onOpen();
          openFromCompare(id);
        }}
      />
      <PageRows columns={columns} />
    </>
  );
  return (
    <>
      <div className="flex h-14 shrink-0 items-center gap-3 border-b pr-3 pl-5 max-md:gap-2 max-md:pr-1.5 max-md:pl-4">
        <SheetTitle className="min-w-0 flex-1 truncate text-xl font-bold tabular-nums max-md:text-md/5 max-md:whitespace-normal">
          {en.compare.title(formatInteger(columns.length))}
        </SheetTitle>
        {listings.length > 0 && (
          <Button type="button" variant="outline" onClick={showOnMap}>
            {en.compare.showOnMap}
          </Button>
        )}
        <SheetClose asChild>
          <Button type="button" variant="ghost" size="icon" aria-label={en.shell.close}>
            <X aria-hidden="true" />
          </Button>
        </SheetClose>
      </div>
      {/* The names of the rows and the heads of the columns stay in sight as it scrolls. The
          scroll padding keeps what the keyboard reaches clear of them. */}
      <div className="relative min-h-0 flex-1 scroll-pt-16 scroll-pl-44 overflow-auto overscroll-contain max-md:scroll-pt-24 max-md:scroll-pl-4">
        <table
          aria-label={en.compare.tray}
          className="table-fixed border-separate border-spacing-0 tabular-nums"
          style={{ width: `min(100%, ${widest}rem)`, minWidth: `${narrowest}rem` }}
        >
          <colgroup>
            {!phone && <col style={{ width: `${NAMES_REM}rem` }} />}
            {columns.map(({ id }) => (
              <col key={id} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {!phone && <td className="sticky top-0 left-0 z-20 border-b bg-background" />}
              {columns.map(({ id, letter, listing }) => (
                <th
                  key={id}
                  scope="col"
                  className="sticky top-0 z-10 border-b bg-background py-2 pr-3 pl-4 text-left align-top font-normal max-md:pt-0 max-md:pr-1"
                >
                  {/* On a phone the title is under the letter and the button. */}
                  <span className="flex items-start gap-2 max-md:flex-wrap max-md:items-center max-md:justify-between max-md:gap-y-0">
                    <Letter>{letter}</Letter>
                    <span
                      lang="es"
                      className="line-clamp-2 min-w-0 flex-1 pt-px font-semibold wrap-anywhere max-md:order-1 max-md:basis-full max-md:pr-2 max-md:text-xs"
                    >
                      {listing?.title ?? id}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      data-remove
                      aria-label={en.compare.remove(letter)}
                      onClick={(event) => remove(event, id)}
                      className="-mt-1 max-md:mt-0"
                    >
                      <X aria-hidden="true" />
                    </Button>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          {phone ? rows : <tbody>{rows}</tbody>}
        </table>
      </div>
    </>
  );
}

/**
 * A row of the table: its name, and a cell per listing. On a phone the name is a line of its
 * own over the cells, and the two lines are a group of rows that it is the name of.
 */
function Row(props: { name: string; lang?: 'es'; count: number; children: ReactNode }) {
  const { name, lang, count, children } = props;
  const phone = useIsPhone();
  if (phone) {
    return (
      <tbody>
        <tr>
          <th
            scope="rowgroup"
            lang={lang}
            colSpan={count}
            className="pt-2 text-left text-xs font-normal text-muted-foreground"
          >
            {/* It stays in sight while the columns scroll sideways. */}
            <span className="sticky left-0 inline-block px-4">{name}</span>
          </th>
        </tr>
        <tr>{children}</tr>
      </tbody>
    );
  }
  return (
    <tr>
      <th
        scope="row"
        lang={lang}
        className="sticky left-0 z-10 border-b bg-background py-2 pr-2 pl-5 text-left align-top font-normal wrap-break-word text-muted-foreground"
      >
        {name}
      </th>
      {children}
    </tr>
  );
}

/** What the app knows of each listing without its page, and what the user made of it. */
function CardRows(props: { columns: readonly Column[]; onOpen: (id: string) => void }) {
  const { columns, onOpen } = props;
  const { op } = useUrlState();
  const { marks } = useMarks();
  const { compare, listing: words } = en;
  const { facts } = words;
  const loaded = columns.flatMap(({ listing }) => listing ?? []);
  const houses = loaded.filter((listing) => listing.property_type === 'house').length;
  const onlyHouses = houses > 0 && houses === loaded.length;
  // The listing the distances are measured from: the first one that is there.
  const from = columns.find(({ listing }) => listing !== undefined);

  /** A row: its name, and what `cell` says of each listing. */
  const row = (
    name: string,
    cell: (listing: ListingRow, column: Column) => ReactNode,
    // The figure whose best value is marked, which one that is, and the word for it.
    best?: [of: (listing: ListingRow) => number | null, which: 'lowest' | 'highest', word: string],
  ) => {
    const figures = columns.map(({ listing }) => (listing && best ? best[0](listing) : null));
    const marked = best ? bestOf(figures, best[1]) : null;
    return (
      <Row name={name} count={columns.length}>
        {columns.map((column, place) => {
          const isBest = marked?.has(place) ?? false;
          return (
            <td key={column.id} className={cn(CELL, isBest && 'font-semibold')}>
              <span className="flex flex-wrap items-start gap-x-2 gap-y-1">
                {(column.listing && cell(column.listing, column)) || en.shell.missing}
                {isBest && <Badge variant="outline">{best?.[2]}</Badge>}
              </span>
            </td>
          );
        })}
      </Row>
    );
  };

  return (
    <>
      <Row name={compare.listing} count={columns.length}>
        {columns.map(({ id, listing }) => (
          <td key={id} className={CELL}>
            {listing ? (
              <Looks listing={listing} onOpen={() => onOpen(id)} />
            ) : (
              en.panel.notActive(id, op)
            )}
          </td>
        ))}
      </Row>
      {row(
        en.filters.priceTitle[op],
        (listing) => (
          <PriceText listing={listing} layout="stacked" />
        ),
        [amountOf, 'lowest', compare.lowest],
      )}
      {row(
        facts.perM2,
        (listing) =>
          perM2Text(listing) !== null && (
            <span className="inline-flex items-center gap-1.5">
              <HeatDot perM2={perM2Of(listing)} listed={listing.delisted_at === null} />
              {perM2Text(listing)}
            </span>
          ),
        [perM2Of, 'lowest', compare.lowest],
      )}
      {row(
        onlyHouses ? facts.builtArea : en.filters.area,
        ({ area_m2 }, { page }) =>
          area_m2 === null ? stated(page.specs ?? [], 'Superficie útil') : formatArea(area_m2),
        [({ area_m2 }) => area_m2, 'highest', compare.largest],
      )}
      {row(
        onlyHouses ? facts.land : houses > 0 ? compare.totalOrLand : facts.totalArea,
        ({ total_area_m2 }, { page }) => totalAreaText(page.specs ?? [], total_area_m2),
      )}
      {row(facts.bedrooms, ({ bedrooms }, { page }) =>
        bedrooms === null ? stated(page.specs ?? [], 'Dormitorios') : formatInteger(bedrooms),
      )}
      {row(facts.bathrooms, ({ bathrooms }, { page }) =>
        bathrooms === null ? stated(page.specs ?? [], 'Baños') : formatInteger(bathrooms),
      )}
      {op === 'rent' &&
        row(
          words.furnished,
          ({ furnished }) => furnished !== null && (furnished ? en.table.yes : en.table.no),
        )}
      {row(facts.daysOnMarket, ({ days_on_market, min_days_on_market }) =>
        days_on_market === null
          ? words.atLeastDays(formatInteger(min_days_on_market))
          : formatInteger(days_on_market),
      )}
      {/* The price of a project is the lowest of its homes: a change is not one home's. */}
      {row(
        compare.priceChange,
        (listing) => !listing.is_project && <PriceChange listing={listing} />,
      )}
      {row(compare.location, (listing, column) => (
        <span className="flex flex-col gap-0.5">
          {from?.listing && column !== from && (
            <span>
              {locationKey(listing.lat, listing.lon) ===
              locationKey(from.listing.lat, from.listing.lon)
                ? compare.samePlace(from.letter)
                : compare.distance(formatDistance(distanceM(from.listing, listing)), from.letter)}
            </span>
          )}
          <NewTabLink
            href={`https://www.google.com/maps/search/?api=1&query=${listing.lat},${listing.lon}`}
            className="text-xs"
          >
            {compare.googleMaps}
          </NewTabLink>
        </span>
      ))}
      {row(en.marks.column, ({ id }) => {
        const status = marks.get(id)?.status;
        return status && (status === 'favorite' ? en.marks.isFavourite : en.marks.isDiscarded);
      })}
      {row(en.marks.note, ({ id }) => {
        const mark = marks.get(id);
        return hasNote(mark) && <span className="whitespace-pre-line">{mark?.note}</span>;
      })}
    </>
  );
}

/** Its picture, its tags and the ways to it: in the app, and on the portal. */
function Looks({ listing, onOpen }: { listing: ListingRow; onOpen: () => void }) {
  const notSeen = notSeenLine(listing, 'full');
  return (
    <div className="flex flex-col items-start gap-2">
      <CoverImage id={listing.cover_id} className="aspect-[4/3] w-full max-w-72" />
      <div className="flex flex-wrap gap-1 empty:hidden">
        {notSeen !== null && <Badge variant="outline">{notSeen}</Badge>}
        <KindTags listing={listing} />
        <PriceCutTag listing={listing} />
        {isNew(listing) && <Badge variant="fresh">{en.listing.isNew}</Badge>}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button type="button" variant="outline" size="sm" onClick={onOpen}>
          {en.compare.details}
        </Button>
        {listing.url && (
          <NewTabLink href={listing.url} className="text-xs">
            {en.compare.onPortal}
          </NewTabLink>
        )}
      </div>
    </div>
  );
}

/** The last change of the price, and how far it is under its highest when it had several. */
function PriceChange({ listing }: { listing: ListingRow }) {
  const { price_change_count: changes, price_change_pct: percent, price_changed_at: at } = listing;
  const { compare } = en;
  if (changes === 0 || at === null) {
    return compare.noChange;
  }
  const date = formatDateShort(at);
  const drop = listing.drop_from_peak_pct;
  // A change of currency, or of a few pesos, rounds to nothing.
  const known = percent !== null && Math.abs(percent) >= 0.05;
  return (
    <span className="flex flex-col gap-0.5">
      {known
        ? compare.moved(formatPct(Math.abs(percent)), percent > 0, date)
        : compare.changed(date)}
      {changes > 1 && drop !== null && drop <= -0.05 && (
        <span className="text-xs text-muted-foreground">{compare.belowPeak(formatPct(-drop))}</span>
      )}
    </span>
  );
}

/**
 * What the pages of the listings state: the specifications that tell them apart in a row each,
 * and those that are the same in all of them in one line. In Spanish, as the pages have them.
 */
function PageRows({ columns }: { columns: readonly Column[] }) {
  const { op } = useUrlState();
  const { differ, same } = specRows(
    columns.map(({ page }) => page.specs),
    op === 'rent' ? [...TOLD, FURNISHED] : TOLD,
  );
  const inState = (state: PageSpecs['state']) => columns.filter(({ page }) => page.state === state);
  const letters = (some: readonly Column[]) => some.map(({ letter }) => letter).join(', ');
  const failed = inState('failed');
  const unread = inState('unread');
  const phone = useIsPhone();

  const heading = (
    <tr>
      <th
        scope="rowgroup"
        colSpan={columns.length + (phone ? 0 : 1)}
        className="border-b pt-6 pb-2 text-left font-semibold tracking-tight"
      >
        {/* What it says stays in sight while the columns scroll sideways. */}
        <span className="sticky left-5 inline-flex flex-wrap items-baseline gap-x-3 max-md:left-0 max-md:px-4">
          {en.listing.specs}
          <span className="text-xs font-normal tracking-normal text-muted-foreground">
            {inState('loading').length > 0 && <span role="status">{en.compare.loadingSpecs}</span>}
            {failed.length > 0 && (
              <span role="alert">
                {en.compare.specsNotLoaded(letters(failed))}{' '}
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  onClick={() => {
                    for (const { page } of failed) {
                      page.retry();
                    }
                  }}
                  className="h-auto px-0 underline max-md:min-h-11 max-md:min-w-11"
                >
                  {en.shell.retry}
                </Button>{' '}
              </span>
            )}
            {unread.length > 0 && en.compare.pageUnread(letters(unread))}
          </span>
        </span>
      </th>
    </tr>
  );
  return (
    <>
      {phone ? <tbody>{heading}</tbody> : heading}
      {differ.map(({ name, texts }) => (
        <Row key={name} name={name} lang="es" count={columns.length}>
          {columns.map(({ id }, place) => (
            <td key={id} lang="es" className={CELL}>
              {texts[place] ?? en.shell.missing}
            </td>
          ))}
        </Row>
      ))}
      {same.length > 0 && (
        <Row name={en.compare.same} count={columns.length}>
          <td lang="es" colSpan={columns.length} className={cn(CELL, 'text-foreground-soft')}>
            {/* On a phone as wide as the screen, also with more columns than fit. */}
            <span className="max-md:sticky max-md:left-4 max-md:block max-md:w-[calc(100vw-2rem)]">
              {same
                .map(({ name, texts }) => `${name}: ${texts.find((text) => text !== null)}`)
                .join(' · ')}
            </span>
          </td>
        </Row>
      )}
    </>
  );
}
