// Tags that a row of the list and a row of the table show the same way.
import { Badge } from '@/components/ui/badge';
import type { ListingRow } from '@/data/schema';
import { en } from '@/i18n/en';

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
