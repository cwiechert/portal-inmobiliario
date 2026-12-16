// What the listings the filters keep have in common (the Analysis panel): what is usual among
// them, and how that changes with the bedrooms. Prices are skewed (a few homes cost ten times
// the rest), so what is usual is the median and the half of the listings around it, never a mean.
import type { ListingRow, Operation } from '@/data/schema';
import { percentile } from '@/lib/stats';
import {
  BEDS,
  type Filters,
  hasBeds,
  histogram,
  isFurnished,
  RANGES,
  type RangeDomain,
  type RangeName,
  rangeDomain,
  rangeValues,
} from './filters';

/** With fewer listings than this a median says little: it is shown in grey. */
export const FEW_LISTINGS = 15;

export type Spread = {
  /** The listings that have the figure. */
  count: number;
  /** The median, and the two ends of the half of the listings around it. */
  median: number;
  low: number;
  high: number;
  /** How the listings are spread between the ends of `domain`: the ends hold what is beyond. */
  domain: RangeDomain;
  bars: number[];
};

/** What is usual of a figure among the listings; null when none of them has it. */
export function spreadOf(
  rows: readonly ListingRow[],
  name: Exclude<RangeName, 'days'>,
  operation: Operation,
  bins: number,
): Spread | null {
  // In order once: everything below sorts them again, which costs little when they already are.
  const values = rangeValues(rows, name).sort((a, b) => a - b);
  const domain = rangeDomain(values, RANGES[name].step[operation]);
  const median = percentile(values, 0.5);
  const low = percentile(values, 0.25);
  const high = percentile(values, 0.75);
  if (domain === null || median === null || low === null || high === null) {
    return null;
  }
  return { count: values.length, median, low, high, domain, bars: histogram(values, domain, bins) };
}

/** The median of a figure, and how many listings it is of. */
export type Middle = { count: number; median: number | null };

function middleOf(values: readonly number[]): Middle {
  return { count: values.length, median: percentile(values, 0.5) };
}

/** The days on the market of the listings with a known date. */
export function daysOnMarket(rows: readonly ListingRow[]): Middle {
  return middleOf(rangeValues(rows, 'days'));
}

/** The listings that ask less than they once did, and how much less, in percent (negative). */
export function priceCuts(rows: readonly ListingRow[]): Middle {
  return middleOf(
    rows.flatMap(({ drop_from_peak_pct: drop }) => (drop !== null && drop < 0 ? drop : [])),
  );
}

/** What the table by bedrooms sets side by side. */
const COLUMNS = {
  unfurnished: (row: ListingRow) => isFurnished(row, 'no'),
  furnished: (row: ListingRow) => isFurnished(row, 'yes'),
  apartment: (row: ListingRow) => row.property_type === 'apartment',
  house: (row: ListingRow) => row.property_type === 'house',
  all: () => true,
};
export type SegmentColumn = keyof typeof COLUMNS;

/**
 * The columns of that table: whether a home for rent is furnished, which the portal does not
 * say of one for sale; for the sales the two types, or the one that is chosen.
 */
export function segmentColumns(operation: Operation, type: Filters['type']): SegmentColumn[] {
  if (operation === 'rent') {
    return ['unfurnished', 'furnished', 'all'];
  }
  return type === null ? ['apartment', 'house', 'all'] : [type];
}

/**
 * The filters without the ones that choose a row or a column of the table, so it can always be
 * read whole: what the bedrooms and the furnishing that were not chosen cost is what it is for.
 */
export function segmentFilters(filters: Filters): Filters {
  return { ...filters, beds: [], furn: null };
}

/** The median price, or price per m², by bedrooms (`BEDS`, a row each) and column. */
export function segmentTable(
  rows: readonly ListingRow[],
  name: 'price' | 'ppm2',
  columns: readonly SegmentColumn[],
): Middle[][] {
  return BEDS.map((beds) => {
    const ofRow = rows.filter((row) => hasBeds(row, beds));
    return columns.map((column) => middleOf(rangeValues(ofRow.filter(COLUMNS[column]), name)));
  });
}
