import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { CoverImage } from '@/components/CoverImage';
import { KindTags } from '@/components/KindTags';
import { flatParts } from '@/components/listingText';
import { MarkerDot } from '@/components/MarkerDot';
import { PriceText } from '@/components/PriceText';
import { Button } from '@/components/ui/button';
import type { ListingRow } from '@/data/schema';
import type { LocationGroup } from '@/domain/locations';
import { getCurrentMap } from '@/features/map/mapInstance';
import { MarkSigns } from '@/features/marks/MarkButtons';
import { en } from '@/i18n/en';
import { formatClp, formatInteger } from '@/lib/format';
import { animationMs } from '@/lib/motion';

type Props = {
  /** The location that was tapped. */
  group: LocationGroup;
  /** Its listings that match the filters, cheapest first; at least one. */
  members: readonly ListingRow[];
  /** Opens the listing, or the list of a building with several. */
  onOpen: () => void;
  onHide: () => void;
};

/** The marker that was tapped stays at least this far above the card. */
const CLEARANCE_PX = 28;

/**
 * Phone layout: what the tapped marker stands for, in a card over the bottom of the map. A
 * finger cannot hover, so this takes the place of the popup; a tap on the card opens the listing
 * (or the building's list) over the whole screen.
 */
export function PhoneMapCard({ group, members, onOpen, onHide }: Props) {
  const card = useRef<HTMLDivElement>(null);
  const { key, lon, lat } = group;

  // The card covers the bottom of the map: a marker tapped there is brought up into view.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per marker, not when it is drawn again
  useEffect(() => {
    const map = getCurrentMap();
    if (typeof map === 'string' || !card.current) {
      return;
    }
    const lowest = map.getContainer().clientHeight - card.current.offsetHeight - CLEARANCE_PX;
    const { y } = map.project([lon, lat]);
    if (y > lowest) {
      map.panBy([0, y - lowest], { duration: animationMs() });
    }
  }, [key]);

  const [only] = members;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields
    <div
      ref={card}
      role="group"
      aria-label={en.phone.tapped}
      className="absolute inset-x-2 bottom-2 z-10 flex overflow-hidden rounded-lg bg-background shadow-overlay"
    >
      <button
        type="button"
        data-map-card
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 p-2.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {members.length === 1 && only ? <One listing={only} /> : <Several members={members} />}
      </button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={en.phone.hideCard}
        onClick={onHide}
        className="rounded-none text-muted-foreground"
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}

/**
 * As a row of the list: the price, with what it is made of under it here, the flat, then the
 * title.
 */
function One({ listing }: { listing: ListingRow }) {
  const parts = flatParts(listing);
  // On two lines for a sale, whose millions per m² do not fit next to the rest of the flat.
  const lines = listing.operation === 'sale' ? parts : [parts.join(' · ')];
  return (
    <>
      <CoverImage id={listing.cover_id} className="h-[60px] w-20" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-md font-semibold tracking-tight">
          <PriceText listing={listing} layout="stacked" />
        </span>
        {lines.map((line) => (
          <span key={line} className="truncate tabular-nums text-foreground-soft">
            {line}
          </span>
        ))}
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <MarkSigns id={listing.id} />
          <span className="min-w-0 flex-1 truncate">{listing.title ?? listing.id}</span>
          <KindTags listing={listing} />
        </span>
      </span>
    </>
  );
}

function Several({ members }: { members: readonly ListingRow[] }) {
  const prices = members.flatMap((member) => member.total_clp ?? []);
  const lowest = Math.min(...prices);
  const highest = Math.max(...prices);
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5 py-1">
      <span className="flex items-center gap-2 text-md font-semibold tracking-tight tabular-nums">
        <MarkerDot />
        {en.map.listingsHere(formatInteger(members.length))}
      </span>
      {prices.length > 0 && (
        <span className="tabular-nums text-foreground-soft">
          {lowest === highest
            ? formatClp(lowest)
            : en.map.priceRange(formatClp(lowest), formatClp(highest))}
        </span>
      )}
      <span className="text-xs text-muted-foreground">{en.phone.seeAll}</span>
    </span>
  );
}
