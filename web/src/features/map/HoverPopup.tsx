import { useEffect, useState } from 'react';
import { Popup, useMap } from 'react-map-gl/maplibre';
import { CoverImage } from '@/components/CoverImage';
import { factsLine } from '@/components/listingText';
import { PriceText } from '@/components/PriceText';
import type { ListingRow } from '@/data/schema';
import type { LocationGroup } from '@/domain/locations';
import { displayPrice } from '@/domain/price';
import { membersByPrice } from '@/domain/selection';
import { en } from '@/i18n/en';
import { formatClp, formatInteger, formatPerM2 } from '@/lib/format';
import { useUiStore } from '@/state/uiStore';

/** The cover is asked for only after the pointer has rested this long on a marker. */
const COVER_DELAY_MS = 250;
const GROUP_ROWS = 5;

type Props = {
  byId: ReadonlyMap<string, ListingRow>;
  groupByKey: ReadonlyMap<string, LocationGroup>;
};

/**
 * The small window next to the hovered marker. Hovering the map shows the listing (or the
 * listings of a building); hovering a row of the list only labels its marker, because the row
 * already shows the rest. No `anchor`: MapLibre picks the side that keeps it inside the map.
 */
export function HoverPopup({ byId, groupByKey }: Props) {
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
        <ListingPreview listing={only} />
      ) : (
        <GroupPreview members={members} />
      )}
    </Popup>
  );
}

/** The price alone: what it is made of is in the row under the pointer. */
function RowLabel({ listing, count }: { listing: ListingRow; count: number }) {
  return (
    <p className="px-2.5 py-1.5 text-sm font-semibold tracking-tight whitespace-nowrap tabular-nums">
      {displayPrice(listing).main ?? en.shell.missing}
      {count > 1 && (
        <span className="text-xs font-normal tracking-normal text-muted-foreground">
          {' · '}
          {en.map.oneOf(formatInteger(count))}
        </span>
      )}
    </p>
  );
}

function ListingPreview({ listing }: { listing: ListingRow }) {
  // The box is there from the start, so the popup does not change size when the picture comes.
  const [showCover, setShowCover] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShowCover(true), COVER_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);
  const facts = factsLine(listing);

  return (
    <div className="flex w-56 flex-col text-sm">
      {showCover ? (
        <CoverImage path={listing.cover_path} alt="" className="h-[140px] w-full rounded-none" />
      ) : (
        <span aria-hidden="true" className="block h-[140px] w-full bg-muted" />
      )}
      {/* As a row of the list: the price, with what it is made of under it here, the flat, then
          the title. */}
      <div className="flex flex-col gap-0.5 px-3 py-2.5">
        <p className="text-md font-semibold tracking-tight">
          <PriceText listing={listing} layout="stacked" />
        </p>
        <p className="tabular-nums text-foreground-soft">
          {facts}
          {facts !== '' && listing.total_clp_per_m2 !== null && ' · '}
          {listing.total_clp_per_m2 !== null && formatPerM2(listing.total_clp_per_m2)}
        </p>
        <p className="truncate text-xs text-muted-foreground">{listing.title ?? listing.id}</p>
      </div>
    </div>
  );
}

function GroupPreview({ members }: { members: readonly ListingRow[] }) {
  const prices = members.flatMap((member) => member.total_clp ?? []);
  const lowest = Math.min(...prices);
  const highest = Math.max(...prices);
  const extra = members.length - GROUP_ROWS;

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
      <ul className="mt-1 flex flex-col gap-1 border-t pt-2 tabular-nums">
        {members.slice(0, GROUP_ROWS).map((member) => (
          <li key={member.id} className="flex items-baseline justify-between gap-3">
            <span className="font-semibold whitespace-nowrap">
              {displayPrice(member).main ?? en.shell.missing}
            </span>
            <span className="truncate text-xs text-foreground-soft">{factsLine(member)}</span>
          </li>
        ))}
      </ul>
      {extra > 0 && (
        <p className="text-xs text-muted-foreground">{en.map.more(formatInteger(extra))}</p>
      )}
    </div>
  );
}
