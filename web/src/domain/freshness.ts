// How old the listings on screen are. The pipeline runs once a day, and each kind of listing is
// searched on its own, so one may stop being updated while the others go on.
import type { ListingRow } from '@/data/schema';

/** A daily run that GitHub starts late comes within this many hours of the one before. */
const FRESH_HOURS = 36;

type Seen = Pick<ListingRow, 'property_type' | 'last_seen_at'>;

/** Between two timestamps of the database, both in Chile time without saying so. */
function hoursBetween(from: string, to: string): number {
  // `2026-12-04T08:12:03.123456`: to the second, and as if both were in UTC.
  const at = (value: string) => Date.parse(`${value.slice(0, 19).replace(' ', 'T')}Z`);
  return (at(to) - at(from)) / 3_600_000;
}

/**
 * When the listings of a mode were last updated, if that is too long ago; null while they are
 * fresh. That is when the last of them was seen on the portal, for apartments and houses
 * apart: `type` says which of the two is old, and is null when all are. `now` is the
 * database's, never the browser's.
 */
export function staleSince(
  rows: readonly Seen[],
  now: string,
): { at: string; type: ListingRow['property_type'] | null } | null {
  const newest = new Map<ListingRow['property_type'], string>();
  for (const { property_type: type, last_seen_at: seen } of rows) {
    if (seen !== null && seen > (newest.get(type) ?? '')) {
      newest.set(type, seen);
    }
  }
  const old = [...newest].filter(([, at]) => hoursBetween(at, now) > FRESH_HOURS);
  const [oldest] = old.sort(([, a], [, b]) => (a < b ? -1 : 1));
  if (oldest === undefined) {
    return null;
  }
  const [type, at] = oldest;
  return { at, type: old.length < newest.size ? type : null };
}
