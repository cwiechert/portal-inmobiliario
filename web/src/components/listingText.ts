// Short texts about a listing that several components show the same way.
import type { ListingRow } from '@/data/schema';
import { en } from '@/i18n/en';
import { formatArea, formatInteger } from '@/lib/format';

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

/** Listed with a known date in the last 3 days. */
export function isNew(listing: Pick<ListingRow, 'days_on_market' | 'listed_date_source'>): boolean {
  return (
    listing.listed_date_source !== 'unknown' &&
    listing.days_on_market !== null &&
    listing.days_on_market <= 3
  );
}
