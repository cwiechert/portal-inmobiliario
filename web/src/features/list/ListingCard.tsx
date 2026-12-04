import { useEffect } from 'react';
import { handleRowKeyDown } from '@/app/listKeyboard';
import { clearRowHoverOf, useRowHover } from '@/app/useRowHover';
import { CoverImage } from '@/components/CoverImage';
import { factsLine, isNew, listedLine } from '@/components/listingText';
import { PriceText } from '@/components/PriceText';
import type { ListingRow } from '@/data/schema';
import { locationKey } from '@/domain/locations';
import { en } from '@/i18n/en';
import { formatPerM2 } from '@/lib/format';
import { useIsHovered, useUiStore } from '@/state/uiStore';

type Props = {
  listing: ListingRow;
  /** The row that is in the Tab order when the keyboard has not been on any row of this list. */
  firstTabStop: boolean;
  onOpen: (id: string) => void;
};

/** One listing as a row of the results or of a building's list. The whole row is a button. */
export function ListingCard({ listing, firstTabStop, onOpen }: Props) {
  const locKey = locationKey(listing.lat, listing.lon);
  const hovered = useIsHovered(listing.id, locKey);
  const active = useUiStore((state) => state.activeRowId === listing.id);
  const { onFocus, ...hoverHandlers } = useRowHover(listing.id, locKey);
  const facts = factsLine(listing);

  // A row taken away while the pointer is on it gets no "leave" event.
  useEffect(() => () => clearRowHoverOf(listing.id), [listing.id]);

  return (
    <li>
      <button
        type="button"
        data-row={listing.id}
        data-hovered={hovered || undefined}
        tabIndex={active || firstTabStop ? 0 : -1}
        onClick={() => onOpen(listing.id)}
        onKeyDown={handleRowKeyDown}
        onFocus={(event) => {
          useUiStore.getState().setActiveRow(listing.id);
          onFocus(event);
        }}
        {...hoverHandlers}
        className="flex w-full gap-3 border-b px-4 py-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-hovered:bg-accent"
      >
        <CoverImage path={listing.cover_path} alt="" lazy className="h-[72px] w-24" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-semibold">
            <PriceText listing={listing} layout="inline" />
          </span>
          <span className="truncate">{listing.title ?? listing.id}</span>
          <span className="tabular-nums text-muted-foreground">
            {facts}
            {facts !== '' && listing.price_clp_per_m2 !== null && ' · '}
            {listing.price_clp_per_m2 !== null && formatPerM2(listing.price_clp_per_m2)}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            {listedLine(listing)}
            {isNew(listing) && <Badge>{en.listing.isNew}</Badge>}
            {listing.furnished === true && <Badge>{en.listing.furnished}</Badge>}
          </span>
        </span>
      </button>
    </li>
  );
}

function Badge({ children }: { children: string }) {
  return (
    <span className="rounded border px-1.5 py-px font-medium text-foreground">{children}</span>
  );
}
