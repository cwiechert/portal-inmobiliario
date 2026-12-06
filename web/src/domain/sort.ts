// The order of the results. The key is `<column>.<direction>`, as it is written in the URL.
// The price is the rent plus the building fees (`total_clp`), as everywhere a price is shown.
import type { ListingRow } from '@/data/schema';

export const SORT_KEYS = [
  'listed_date.desc',
  'listed_date.asc',
  'total_clp.asc',
  'total_clp.desc',
  'total_clp_per_m2.asc',
  'total_clp_per_m2.desc',
  'area_m2.desc',
  'area_m2.asc',
] as const;
export type SortKey = (typeof SORT_KEYS)[number];

/** Newest first. */
export const DEFAULT_SORT: SortKey = 'listed_date.desc';

type Column = 'listed_date' | 'total_clp' | 'total_clp_per_m2' | 'area_m2';

function sortValue(row: ListingRow, column: Column): number | string | null {
  if (column === 'listed_date') {
    // A listing without a known date has no place in an order by date.
    return row.listed_date_source === 'unknown' ? null : row.listed_date;
  }
  return row[column];
}

/**
 * A sorted copy. Listings without the value go last in both directions, and ties are settled by
 * id, so the order is always the same.
 */
export function sortListings(rows: readonly ListingRow[], sort: SortKey): ListingRow[] {
  const [column, direction] = sort.split('.') as [Column, 'asc' | 'desc'];
  const sign = direction === 'asc' ? 1 : -1;
  const byId = (a: ListingRow, b: ListingRow) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return [...rows].sort((a, b) => {
    const left = sortValue(a, column);
    const right = sortValue(b, column);
    if (left === null || right === null) {
      return left === right ? byId(a, b) : left === null ? 1 : -1;
    }
    if (left === right) {
      return byId(a, b);
    }
    return left < right ? -sign : sign;
  });
}
