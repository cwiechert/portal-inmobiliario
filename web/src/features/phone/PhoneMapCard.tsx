import { X } from 'lucide-react';
import { Fragment, useEffect, useRef } from 'react';
import { CoverImage } from '@/components/CoverImage';
import { HeatDot } from '@/components/HeatDot';
import { KindTags, PriceCutTag } from '@/components/KindTags';
import { flatParts, priceSpan } from '@/components/listingText';
import { PriceText } from '@/components/PriceText';
import { Button } from '@/components/ui/button';
import type { ListingRow } from '@/data/schema';
import { type LocationGroup, medianPerM2 } from '@/domain/locations';
import { getCurrentMap } from '@/features/map/mapInstance';
import { MarkSigns } from '@/features/marks/MarkButtons';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';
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
  return (
    <>
      <CoverImage id={listing.cover_id} className="h-[60px] w-20" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-md font-semibold tracking-tight">
          <PriceText listing={listing} layout="stacked" />
        </span>
        {/* On a narrow phone the dearest sales need a second line: the price per m² goes whole. */}
        <span className="tabular-nums text-foreground-soft">
          {flatParts(listing).map((part, index) => (
            <Fragment key={part}>
              {index > 0 && ' · '}
              <span className="whitespace-nowrap">{part}</span>
            </Fragment>
          ))}
        </span>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <MarkSigns id={listing.id} />
          <span lang="es" className="min-w-0 flex-1 truncate">
            {listing.title ?? listing.id}
          </span>
          <KindTags listing={listing} />
          <PriceCutTag listing={listing} />
        </span>
      </span>
    </>
  );
}

function Several({ members }: { members: readonly ListingRow[] }) {
  const prices = priceSpan(members);
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5 py-1">
      <span className="flex items-center gap-2 text-md font-semibold tracking-tight tabular-nums">
        <HeatDot
          perM2={medianPerM2(members)}
          listed={members.some((member) => member.delisted_at === null)}
          marker
        />
        {en.map.listingsHere(formatInteger(members.length))}
      </span>
      {prices !== null && <span className="tabular-nums text-foreground-soft">{prices}</span>}
      <span className="text-xs text-muted-foreground">{en.phone.seeAll}</span>
    </span>
  );
}
