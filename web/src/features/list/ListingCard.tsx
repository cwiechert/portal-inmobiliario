import { useEffect } from 'react';
import { handleRowKeyDown } from '@/app/listKeyboard';
import { clearRowHoverOf, useRowHover } from '@/app/useRowHover';
import { CoverImage } from '@/components/CoverImage';
import { KindTags, NotSeenTag } from '@/components/KindTags';
import { factsLine, isNew, listedLine, notSeenLine } from '@/components/listingText';
import { PriceText } from '@/components/PriceText';
import { Badge } from '@/components/ui/badge';
import type { ListingRow } from '@/data/schema';
import { locationKey } from '@/domain/locations';
import { isOutlier } from '@/domain/quality';
import { MarkButtons, MarkSigns } from '@/features/marks/MarkButtons';
import { en } from '@/i18n/en';
import { formatPerM2 } from '@/lib/format';
import { useIsPhone } from '@/lib/useIsPhone';
import { useIsHovered, useUiStore } from '@/state/uiStore';

type Props = {
  listing: ListingRow;
  /** The row that is in the Tab order when the keyboard has not been on any row of this list. */
  firstTabStop: boolean;
  onOpen: (id: string) => void;
};

/**
 * One listing as a row of the results or of a building's list. The whole row is a button.
 * Three lines. The price first (the rent plus the building fees), with what it is made of next
 * to it in small type, so that line has nothing else. Then what the flat is and, at the right
 * edge, the price per m², in one column down the list. The portal's title last, in the faint
 * ink, with how long it has been listed and the tags at its right.
 * The hovered row carries the copper of its marker on its left edge.
 *
 * A button cannot hold other buttons, so the two of the marks (Favourite, Discard) lie over
 * the right end of the price line, next to the row button and not in it. A phone's row has
 * none: its signs say what the listing is, and the buttons are in the panel it opens.
 */
export function ListingCard({ listing, firstTabStop, onOpen }: Props) {
  const locKey = locationKey(listing.lat, listing.lon);
  const hovered = useIsHovered(listing.id, locKey);
  const active = useUiStore((state) => state.activeRowId === listing.id);
  const { onFocus, ...hoverHandlers } = useRowHover(listing.id, locKey);
  const outlier = isOutlier(listing);
  const phone = useIsPhone();
  const notSeen = notSeenLine(listing, 'short');

  // A row taken away while the pointer is on it gets no "leave" event.
  useEffect(() => () => clearRowHoverOf(listing.id), [listing.id]);

  return (
    // The pointer and the keyboard are on the row while they are on any part of it, its
    // buttons too: the handlers are the container's.
    // biome-ignore lint/a11y/noNoninteractiveElementInteractions: it only watches where the pointer and the focus are; what can be pressed are the buttons in it
    <li
      className="group relative"
      onFocus={(event) => {
        useUiStore.getState().setActiveRow(listing.id);
        onFocus(event);
      }}
      {...hoverHandlers}
    >
      <button
        type="button"
        data-row={listing.id}
        data-hovered={hovered || undefined}
        tabIndex={active || firstTabStop ? 0 : -1}
        onClick={() => onOpen(listing.id)}
        onKeyDown={handleRowKeyDown}
        className="relative flex w-full gap-3 border-b px-4 py-2.5 text-left text-sm outline-none before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-highlight before:opacity-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-hovered:bg-accent data-hovered:before:opacity-100"
      >
        <CoverImage id={listing.cover_id} className="h-[60px] w-20" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {/* The room at its right end is the buttons'. */}
          <span className="text-md font-semibold tracking-tight md:pr-13">
            <PriceText listing={listing} layout="inline" />
          </span>
          <span className="flex items-baseline justify-between gap-3 tabular-nums text-foreground-soft">
            <span className="truncate">{factsLine(listing)}</span>
            {listing.total_clp_per_m2 !== null && (
              <span className="shrink-0">{formatPerM2(listing.total_clp_per_m2)}</span>
            )}
          </span>
          <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="min-w-0 flex-1 truncate">{listing.title ?? listing.id}</span>
            {/* The title takes what is left. With three tags on a narrow screen nothing is,
                and then the listed text, or the tag in its place, is cut too: the row does not
                grow wider than the list. */}
            <span className="flex min-w-0 items-center gap-1.5">
              <MarkSigns id={listing.id} only={phone ? undefined : 'note'} />
              {/* How long it has been listed says little once it is listed no more. */}
              {notSeen === null ? (
                <span className="truncate tabular-nums">{listedLine(listing)}</span>
              ) : (
                <NotSeenTag text={notSeen} />
              )}
              <KindTags listing={listing} />
              {notSeen === null && isNew(listing) && (
                <Badge variant="fresh">{en.listing.isNew}</Badge>
              )}
              {listing.furnished === true && (
                <Badge variant="furnished">{en.listing.furnished}</Badge>
              )}
              {outlier && <Badge variant="outline">{en.quality.badge}</Badge>}
            </span>
          </span>
        </span>
      </button>
      {!phone && (
        <MarkButtons
          id={listing.id}
          look="icons"
          tabStop={active || firstTabStop}
          className="absolute top-2 right-3"
        />
      )}
    </li>
  );
}
