// What the signed-in user made of the listings (design 4.10): a favourite or a discarded one,
// and a note. Which listings each view of the marks shows, and the marks as a file.
import type { ListingRow, UserListingState } from '@/data/schema';

/**
 * The views of the marks, as the URL names them (`mine`). Without one, the everyday view: the
 * listings that are listed and were not discarded.
 */
export const MINE = ['fav', 'noted', 'discarded', 'all'] as const;
export type Mine = (typeof MINE)[number];

export type Mark = Pick<UserListingState, 'status' | 'note'>;
/** The marks by listing id. A listing without an entry has no mark. */
export type Marks = ReadonlyMap<string, Mark>;

export const NO_MARKS: Marks = new Map();

/** A note of spaces alone is no note. */
export function hasNote(mark: Mark | undefined | null): boolean {
  return (mark?.note ?? '').trim() !== '';
}

/** A favourite or a listing with a note: what is kept in sight after the portal drops it. */
export function isKept(mark: Mark | undefined | null): boolean {
  return mark?.status === 'favorite' || hasNote(mark);
}

/**
 * Whether a view of the marks shows a listing.
 * - none (`null`): listed, and not discarded.
 * - `fav`: a favourite, listed or not any more.
 * - `noted`: has a note, listed or not any more.
 * - `discarded`: discarded and still listed.
 * - `all`: every listed one, and the favourites and noted ones that are no longer listed.
 */
export function inMineView(
  row: Pick<ListingRow, 'delisted_at'>,
  mark: Mark | undefined,
  mine: Mine | null,
): boolean {
  const listed = row.delisted_at === null;
  switch (mine) {
    case null:
      return listed && mark?.status !== 'discarded';
    case 'fav':
      return mark?.status === 'favorite';
    case 'noted':
      return hasNote(mark);
    case 'discarded':
      return listed && mark?.status === 'discarded';
    case 'all':
      return listed || isKept(mark);
  }
}

/**
 * The listings the app works on: the listed ones, and the marked ones (`kept`) that were loaded
 * because they were not. One that the portal lists again is in both until the app is opened
 * again, and counts once, as listed.
 */
export function loadedRows(rows: readonly ListingRow[], kept: readonly ListingRow[]): ListingRow[] {
  const listed = new Set(kept.length === 0 ? [] : rows.map((row) => row.id));
  return [...rows, ...kept.filter((row) => !listed.has(row.id))];
}

/** The ids of the favourites and of the listings with a note, in order. */
export function keptIds(marks: Marks): string[] {
  return [...marks]
    .filter(([, mark]) => isKept(mark))
    .map(([id]) => id)
    .sort();
}

/**
 * One cell of a CSV file. Quoted when it holds a comma, a quote or a line break. A cell that a
 * spreadsheet would run as a formula (it starts with `=`, `+`, `-` or `@`) gets an apostrophe in
 * front: titles come from the portal, and anyone can publish one.
 */
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export const MARKS_CSV_HEADER = [
  'listing_id',
  'status',
  'note',
  'title',
  'url',
  'listed',
  'operation',
  'property_type',
] as const;

/** The ids of every listing with a status or a note, in order: the lines of the file. */
export function markedIds(marks: Marks): string[] {
  return [...marks]
    .filter(([, mark]) => mark.status !== null || hasNote(mark))
    .map(([id]) => id)
    .sort();
}

/**
 * The marks as a CSV file: one line per listing with a status or a note, by listing id, rents
 * and sales together. What the listing is comes from `byId`; `listed` says whether the portal
 * still has it. Those cells are empty for a listing that the database no longer has.
 */
export function marksCsv(marks: Marks, byId: ReadonlyMap<string, ListingRow>): string {
  const lines = markedIds(marks).map((id) => {
    const mark = marks.get(id);
    const listing = byId.get(id);
    const listed = listing ? (listing.delisted_at === null ? 'yes' : 'no') : '';
    return [
      id,
      mark?.status ?? '',
      hasNote(mark) ? (mark?.note ?? '') : '',
      listing?.title ?? '',
      listing?.url ?? '',
      listed,
      listing?.operation ?? '',
      listing?.property_type ?? '',
    ];
  });
  return [[...MARKS_CSV_HEADER], ...lines]
    .map((cells) => cells.map(csvCell).join(','))
    .join('\r\n')
    .concat('\r\n');
}
