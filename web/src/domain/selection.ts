// What is selected, worked out from the URL (`?id=` and `?loc=`) and the loaded listings.
import type { ListingRow } from '@/data/schema';
import { type LocationGroup, locationKey } from './locations';
import { amountOf } from './price';

/**
 * The location to mark on the map: the open location, or the one of the open listing. Null when
 * nothing is open or the listing is not among the loaded ones.
 */
export function selectedLocationKey(
  selection: { id: string | null; loc: string | null },
  byId: ReadonlyMap<string, ListingRow>,
): string | null {
  if (selection.loc !== null) {
    return selection.loc;
  }
  const listing = selection.id === null ? undefined : byId.get(selection.id);
  return listing ? locationKey(listing.lat, listing.lon) : null;
}

/**
 * The listings of a location, cheapest first (a rent with its building fees); those without a
 * known price go last.
 */
export function membersByPrice(
  group: LocationGroup | undefined,
  byId: ReadonlyMap<string, ListingRow>,
): ListingRow[] {
  const members = (group?.ids ?? []).flatMap((id) => byId.get(id) ?? []);
  const price = (row: ListingRow) => amountOf(row) ?? Number.POSITIVE_INFINITY;
  return members.sort((a, b) => price(a) - price(b) || (a.id < b.id ? -1 : 1));
}

export type Neighbours = {
  /** Position from 1. */
  position: number;
  total: number;
  previous: string | null;
  next: string | null;
};

/** Where `id` sits in an ordered list, for "3 of 18" and the previous and next buttons. */
export function neighboursOf(ids: readonly string[], id: string): Neighbours | null {
  const index = ids.indexOf(id);
  if (index === -1) {
    return null;
  }
  return {
    position: index + 1,
    total: ids.length,
    previous: ids[index - 1] ?? null,
    next: ids[index + 1] ?? null,
  };
}
