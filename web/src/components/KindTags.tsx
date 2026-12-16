// Tags that a row of the list and a row of the table show the same way.
import { ArrowDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { ListingRow } from '@/data/schema';
import { priceCutOf } from '@/domain/priceHistory';
import { en } from '@/i18n/en';
import { formatPct } from '@/lib/format';

/**
 * What a listing is when it is not one apartment, as tags: `House`, and `Project` for one that
 * stands for several homes. Most listings have neither.
 */
export function KindTags({
  listing,
}: {
  listing: Pick<ListingRow, 'property_type' | 'is_project'>;
}) {
  return (
    <>
      {listing.property_type === 'house' && <Badge variant="outline">{en.listing.house}</Badge>}
      {listing.is_project && <Badge variant="outline">{en.listing.project}</Badge>}
    </>
  );
}

/**
 * `↓ 5 %`, how far a listing is below the highest price it was seen at. In whole percents, and
 * rounded down: one that says 5 is among those of the filter of 5% or more.
 */
export function PriceCutTag({ listing }: { listing: Parameters<typeof priceCutOf>[0] }) {
  const cut = priceCutOf(listing);
  if (cut === null) {
    return null;
  }
  return (
    <Badge variant="outline" className="gap-0.5 tabular-nums">
      <ArrowDown aria-hidden="true" />
      <span className="sr-only">{`${en.listing.cut} `}</span>
      {formatPct(Math.floor(cut))}
    </Badge>
  );
}

/**
 * `Not seen since 03-dic`, the longest tag of a row: where the tags next to it leave it too
 * little room its text is cut, and the row does not grow wider.
 */
export function NotSeenTag({ text }: { text: string }) {
  return (
    <Badge variant="outline" className="min-w-0 shrink justify-start tabular-nums">
      <span className="truncate">{text}</span>
    </Badge>
  );
}
