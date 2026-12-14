import { useEffect, useState } from 'react';
import { Popup, useMap } from 'react-map-gl/maplibre';
import { CoverImage } from '@/components/CoverImage';
import { KindTags } from '@/components/KindTags';
import { factsLine, priceLine } from '@/components/listingText';
import { PriceText } from '@/components/PriceText';
import type { ListingRow } from '@/data/schema';
import type { LocationGroup } from '@/domain/locations';
import { membersByPrice } from '@/domain/selection';
import { MarkSigns } from '@/features/marks/MarkButtons';
import { en } from '@/i18n/en';
import { formatClp, formatInteger, formatPerM2 } from '@/lib/format';
import { useUiStore } from '@/state/uiStore';

/** The cover is asked for only after the pointer has rested this long on a marker. */
const COVER_DELAY_MS = 250;
const GROUP_ROWS = 5;

type Props = {
  byId: ReadonlyMap<string, ListingRow>;
  groupByKey: ReadonlyMap<string, LocationGroup>;
  /**
   * True in the small map of the table view: the text alone, without the picture of a listing
   * or the list of a building. That keeps the window low enough to fit above or below any
   * marker of a box 320 px high, which is how MapLibre places it.
   */
  compact: boolean;
};

/**
 * The small window next to the hovered marker. Hovering the map shows the listing (or the
 * listings of a building); hovering a row of the list only labels its marker, because the row
 * already shows the rest. No `anchor`: MapLibre picks the side that keeps it inside the map.
 */
export function HoverPopup({ byId, groupByKey, compact }: Props) {
  const hover = useUiStore((state) => state.hover);
  const { current: map } = useMap();
  const group = hover.locKey === null ? undefined : groupByKey.get(hover.locKey);
  if (!group || !map) {
    return null;
  }
  const fromMap = hover.source === 'map';
  // A row's marker may be off screen, and hover never moves the map: then there is no label.
  if (!fromMap && !map.getBounds().contains([group.lon, group.lat])) {
    return null;
  }
  const members = membersByPrice(group, byId);
  const [only] = members;
  if (!only) {
    return null;
  }
  const hovered = hover.listingId === null ? undefined : byId.get(hover.listingId);

  return (
    <Popup
      // A new popup per marker: MapLibre chooses its side when it opens, with the final content.
      key={`${hover.source}:${group.key}:${hover.listingId}`}
      longitude={group.lon}
      latitude={group.lat}
      closeButton={false}
      closeOnClick={false}
      focusAfterOpen={false}
      offset={14}
      maxWidth="280px"
      className="listing-popup"
    >
      {!fromMap ? (
        <RowLabel listing={hovered ?? only} count={members.length} />
      ) : members.length === 1 ? (
        <ListingPreview listing={only} cover={!compact} />
      ) : (
        <GroupPreview members={members} rows={compact ? 0 : GROUP_ROWS} />
      )}
    </Popup>
  );
}

/** The price alone: what it is made of is in the row under the pointer. */
function RowLabel({ listing, count }: { listing: ListingRow; count: number }) {
  return (
    <p className="px-2.5 py-1.5 text-sm font-semibold tracking-tight whitespace-nowrap tabular-nums">
      {priceLine(listing)}
      {count > 1 && (
        <span className="text-xs font-normal tracking-normal text-muted-foreground">
          {' · '}
          {en.map.oneOf(formatInteger(count))}
        </span>
      )}
    </p>
  );
}

/** The cover of a listing in its popup, asked for only once the pointer has rested on it. */
function PreviewCover({ id }: { id: string | null }) {
  // The box is there from the start, so the popup does not change size when the picture comes.
  const [showCover, setShowCover] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShowCover(true), COVER_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);
  return showCover ? (
    <CoverImage id={id} className="h-[140px] w-full rounded-none" />
  ) : (
    <span aria-hidden="true" className="block h-[140px] w-full bg-muted" />
  );
}

function ListingPreview({ listing, cover }: { listing: ListingRow; cover: boolean }) {
  const facts = factsLine(listing);

  return (
    <div className="flex w-56 flex-col text-sm">
      {cover && <PreviewCover id={listing.cover_id} />}
      {/* As a row of the list: the price, with what it is made of under it here, the flat, then
          the title. */}
      <div className="flex flex-col gap-0.5 px-3 py-2.5">
        <div className="flex items-start justify-between gap-2">
          <p className="text-md font-semibold tracking-tight">
            <PriceText listing={listing} layout="stacked" />
          </p>
          <span className="pt-1">
            <MarkSigns id={listing.id} />
          </span>
        </div>
        <p className="tabular-nums text-foreground-soft">
          {facts}
          {facts !== '' && listing.total_clp_per_m2 !== null && ' · '}
          {listing.total_clp_per_m2 !== null && formatPerM2(listing.total_clp_per_m2)}
        </p>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="min-w-0 flex-1 truncate">{listing.title ?? listing.id}</span>
          <KindTags listing={listing} />
        </p>
      </div>
    </div>
  );
}

/**
 * A building: how many listings, their prices from the lowest to the highest, and the cheapest
 * `rows` of them.
 */
function GroupPreview({ members, rows }: { members: readonly ListingRow[]; rows: number }) {
  const prices = members.flatMap((member) => member.total_clp ?? []);
  const lowest = Math.min(...prices);
  const highest = Math.max(...prices);
  const extra = members.length - rows;

  return (
    <div className="flex w-60 flex-col gap-1 px-3 py-2.5 text-sm">
      <p className="font-semibold tracking-tight tabular-nums">
        {en.map.listingsHere(formatInteger(members.length))}
      </p>
      {prices.length > 0 && (
        <p className="text-xs tabular-nums text-muted-foreground">
          {lowest === highest
            ? formatClp(lowest)
            : en.map.priceRange(formatClp(lowest), formatClp(highest))}
        </p>
      )}
      {rows > 0 && (
        <ul className="mt-1 flex flex-col gap-1 border-t pt-2 tabular-nums">
          {members.slice(0, rows).map((member) => (
            <li key={member.id} className="flex items-baseline justify-between gap-3">
              <span className="flex items-center gap-1.5 font-semibold whitespace-nowrap">
                {priceLine(member)}
                <MarkSigns id={member.id} />
              </span>
              <span className="truncate text-xs text-foreground-soft">{factsLine(member)}</span>
            </li>
          ))}
        </ul>
      )}
      {rows > 0 && extra > 0 && (
        <p className="text-xs text-muted-foreground">{en.map.more(formatInteger(extra))}</p>
      )}
    </div>
  );
}
