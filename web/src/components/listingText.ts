// Short texts about a listing that several components show the same way.
import type { ListingRow } from '@/data/schema';
import { displayPrice } from '@/domain/price';
import { en } from '@/i18n/en';
import { formatArea, formatDate, formatDateShort, formatInteger, formatPerM2 } from '@/lib/format';

/** `2 bd · 2 ba · 70 m²`, leaving out what the listing does not say. */
export function factsLine(listing: Pick<ListingRow, 'bedrooms' | 'bathrooms' | 'area_m2'>): string {
  const parts: string[] = [];
  if (listing.bedrooms !== null) {
    parts.push(en.listing.beds(formatInteger(listing.bedrooms)));
  }
  if (listing.bathrooms !== null) {
    parts.push(en.listing.baths(formatInteger(listing.bathrooms)));
  }
  if (listing.area_m2 !== null) {
    parts.push(formatArea(listing.area_m2));
  }
  return parts.join(' · ');
}

/**
 * The flat and its price per m², for what is narrower than a row of the list: the popup of the
 * map and the phone's card. What is not known is left out.
 */
export function flatParts(listing: ListingRow): string[] {
  const perM2 = listing.total_clp_per_m2 === null ? '' : formatPerM2(listing.total_clp_per_m2);
  return [factsLine(listing), perM2].filter((part) => part !== '');
}

/** The price alone, without what it is made of: `$1.866.000`, or `from $1.866.000` of a project. */
export function priceLine(listing: Parameters<typeof displayPrice>[0]): string {
  const { main, lowest } = displayPrice(listing);
  if (main === null) {
    return en.shell.missing;
  }
  return lowest ? `${en.listing.from} ${main}` : main;
}

/** How long ago it was listed, from the database's count of days (never the browser clock). */
export function listedLine(listing: Pick<ListingRow, 'days_on_market'>): string {
  const days = listing.days_on_market;
  if (days === null) {
    return en.listing.noListedDate;
  }
  if (days <= 0) {
    return en.listing.listedToday;
  }
  return days === 1 ? en.listing.listedYesterday : en.listing.listedDaysAgo(formatInteger(days));
}

/**
 * `Not seen since 03-12-2026` for a listing the portal's search no longer returns (it shows
 * only because the user kept it); null while it is listed. The words make no claim about why.
 * `short` is for a row, where the room is the title's: `Not seen since 03-dic`.
 */
export function notSeenLine(
  listing: Pick<ListingRow, 'delisted_at' | 'last_seen_at'>,
  length: 'full' | 'short',
): string | null {
  if (listing.delisted_at === null) {
    return null;
  }
  const since = listing.last_seen_at ?? listing.delisted_at;
  return en.marks.notSeenSince(length === 'short' ? formatDateShort(since) : formatDate(since));
}
