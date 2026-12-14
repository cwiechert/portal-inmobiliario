// The order of the results. The key is `<column>.<direction>`, as it is written in the URL.
// The price is the one that is shown (`amountOf`): the rent plus the building fees, or the UF of a
// sale. Its keys keep the name of the rents' column in both modes, since addresses are saved.
import type { ListingRow } from '@/data/schema';
import { amountOf, perM2Of } from './price';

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

/** The columns the results can be ordered by; the table's headers of the same name order it. */
export const SORT_COLUMNS = ['listed_date', 'total_clp', 'total_clp_per_m2', 'area_m2'] as const;
export type SortColumn = (typeof SORT_COLUMNS)[number];
export type SortDirection = 'asc' | 'desc';

/** The two halves of a key: `total_clp.asc` is the column `total_clp`, ascending. */
export function sortParts(sort: SortKey): { column: SortColumn; direction: SortDirection } {
  const [column, direction] = sort.split('.') as [SortColumn, SortDirection];
  return { column, direction };
}

/**
 * The order after a click on the header of `column` in the table. A column that is not the
 * current order starts with its first key in `SORT_KEYS` (the cheapest, the largest, the newest
 * first); a click on the column of the current order turns it round.
 */
export function sortAfterClick(current: SortKey, column: SortColumn): SortKey {
  // A column has two keys: the first that is not the current order is the one wanted.
  const next = SORT_KEYS.find((key) => key !== current && sortParts(key).column === column);
  return next ?? current;
}

function sortValue(row: ListingRow, column: SortColumn): number | string | null {
  if (column === 'listed_date') {
    // A listing without a known date has no place in an order by date.
    return row.listed_date_source === 'unknown' ? null : row.listed_date;
  }
  if (column === 'total_clp') {
    return amountOf(row);
  }
  if (column === 'total_clp_per_m2') {
    return perM2Of(row);
  }
  return row[column];
}

/**
 * A sorted copy. Listings without the value go last in both directions, and ties are settled by
 * id, so the order is always the same.
 */
export function sortListings(rows: readonly ListingRow[], sort: SortKey): ListingRow[] {
  const { column, direction } = sortParts(sort);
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
