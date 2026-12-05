// The filters of the bar above the map (design 4.8). A filter that is not set lets every listing
// through; once it is set, a listing that lacks the value it looks at does not match.
// The names are the keys of the URL, where the filters live (state/urlState.ts).
import type { ListingRow } from '@/data/schema';
import { percentile } from '@/lib/stats';
import { fold } from '@/lib/text';
import { isOutlier } from './quality';
import { isInside, type Zone } from './zone';

/** The bedroom chips; the last one means "5 or more". */
export const BEDS = [1, 2, 3, 4, 5] as const;
/** "At least" this many bathrooms. */
export const BATHS = [1, 2, 3, 4] as const;
/** Listed in the last so many days. */
export const AGES = [3, 7, 30, 90] as const;
export const FURNISHED = ['yes', 'no'] as const;

export type Filters = {
  /** Words that must all be in the title, or a listing id. */
  q: string;
  /** Monthly price in pesos, both ends included. */
  pmin: number | null;
  pmax: number | null;
  beds: readonly (typeof BEDS)[number][];
  baths: (typeof BATHS)[number] | null;
  /** Area in m². */
  amin: number | null;
  amax: number | null;
  /** Pesos per m². */
  ppmin: number | null;
  ppmax: number | null;
  furn: (typeof FURNISHED)[number] | null;
  age: (typeof AGES)[number] | null;
  /** True shows the outliers too (domain/quality.ts); they are hidden by default. */
  outl: boolean;
  /** The shape drawn on the map. */
  zone: Zone | null;
};

export const NO_FILTERS: Filters = {
  q: '',
  pmin: null,
  pmax: null,
  beds: [],
  baths: null,
  amin: null,
  amax: null,
  ppmin: null,
  ppmax: null,
  furn: null,
  age: null,
  outl: false,
  zone: null,
};

/** One control of the bar; a range counts as one. */
export const FILTER_GROUPS = [
  'q',
  'price',
  'beds',
  'baths',
  'area',
  'ppm2',
  'furn',
  'age',
  'outl',
  'zone',
] as const;
export type FilterGroup = (typeof FILTER_GROUPS)[number];

/** The three filters with a slider: the column they read, their URL keys and the slider's step. */
export const RANGES = {
  price: { column: 'price_clp', min: 'pmin', max: 'pmax', step: 50_000 },
  area: { column: 'area_m2', min: 'amin', max: 'amax', step: 5 },
  ppm2: { column: 'price_clp_per_m2', min: 'ppmin', max: 'ppmax', step: 500 },
} as const;
export type RangeName = keyof typeof RANGES;

type Check = (row: ListingRow) => boolean;

function inRange(value: number | null, min: number | null, max: number | null): boolean {
  if (min === null && max === null) {
    return true;
  }
  return value !== null && (min === null || value >= min) && (max === null || value <= max);
}

/** The checks a listing must pass; `skip` leaves one control out. */
function checksFor(filters: Filters, skip?: FilterGroup): Check[] {
  const checks = new Map<FilterGroup, Check>();

  const text = filters.q.trim();
  if (text !== '') {
    const terms = fold(text).split(/\s+/);
    const id = text.toLowerCase();
    checks.set('q', (row) => {
      if (row.id.toLowerCase() === id) {
        return true;
      }
      const title = row.title === null ? null : fold(row.title);
      return title !== null && terms.every((term) => title.includes(term));
    });
  }

  for (const name of Object.keys(RANGES) as RangeName[]) {
    const range = RANGES[name];
    const min = filters[range.min];
    const max = filters[range.max];
    if (min !== null || max !== null) {
      checks.set(name, (row) => inRange(row[range.column], min, max));
    }
  }

  const { beds, baths, furn, age, zone } = filters;
  if (beds.length > 0) {
    const most = BEDS[BEDS.length - 1] as number;
    checks.set(
      'beds',
      ({ bedrooms }) =>
        bedrooms !== null &&
        beds.some((count) => (count === most ? bedrooms >= most : bedrooms === count)),
    );
  }
  if (baths !== null) {
    checks.set('baths', (row) => row.bathrooms !== null && row.bathrooms >= baths);
  }
  if (furn !== null) {
    checks.set('furn', (row) => row.furnished === (furn === 'yes'));
  }
  if (age !== null) {
    checks.set(
      'age',
      (row) =>
        row.listed_date_source !== 'unknown' &&
        row.days_on_market !== null &&
        row.days_on_market <= age,
    );
  }
  if (!filters.outl) {
    checks.set('outl', (row) => !isOutlier(row));
  }
  if (zone !== null) {
    checks.set('zone', (row) => isInside(row.lat, row.lon, zone));
  }

  if (skip) {
    checks.delete(skip);
  }
  return [...checks.values()];
}

/** A listing whose age is not known: the "listed" filter never matches it. */
export function isUndated(row: Pick<ListingRow, 'listed_date_source' | 'days_on_market'>): boolean {
  return row.listed_date_source === 'unknown' || row.days_on_market === null;
}

/**
 * The listings that pass every filter, in the order given. With `skip`, that control is ignored:
 * the histogram behind a slider shows the listings chosen by all the other filters.
 */
export function applyFilters(
  rows: readonly ListingRow[],
  filters: Filters,
  skip?: FilterGroup,
): ListingRow[] {
  const checks = checksFor(filters, skip);
  return rows.filter((row) => checks.every((check) => check(row)));
}

/** The controls that are set, in the order of the bar. */
export function activeGroups(filters: Filters): FilterGroup[] {
  const set: Record<FilterGroup, boolean> = {
    q: filters.q.trim() !== '',
    price: filters.pmin !== null || filters.pmax !== null,
    beds: filters.beds.length > 0,
    baths: filters.baths !== null,
    area: filters.amin !== null || filters.amax !== null,
    ppm2: filters.ppmin !== null || filters.ppmax !== null,
    furn: filters.furn !== null,
    age: filters.age !== null,
    outl: filters.outl,
    zone: filters.zone !== null,
  };
  return FILTER_GROUPS.filter((group) => set[group]);
}

const CLEARED: Record<FilterGroup, Partial<Filters>> = {
  q: { q: '' },
  price: { pmin: null, pmax: null },
  beds: { beds: [] },
  baths: { baths: null },
  area: { amin: null, amax: null },
  ppm2: { ppmin: null, ppmax: null },
  furn: { furn: null },
  age: { age: null },
  outl: { outl: false },
  zone: { zone: null },
};

/** What unsetting one control means, as a change of filters. */
export function clearGroup(group: FilterGroup): Partial<Filters> {
  return CLEARED[group];
}

/** How many outliers the other filters let through: the ones hidden, or shown, by `outl`. */
export function countOutliers(rows: readonly ListingRow[], filters: Filters): number {
  return applyFilters(rows, filters, 'outl').filter(isOutlier).length;
}

/** How many listings the "listed" filter can never match, among those the other filters keep. */
export function countUndated(rows: readonly ListingRow[], filters: Filters): number {
  return applyFilters(rows, filters, 'age').filter(isUndated).length;
}

/** The two bounds of a range as a change of filters. */
export function rangeChange(
  name: RangeName,
  min: number | null,
  max: number | null,
): Partial<Filters> {
  switch (name) {
    case 'price':
      return { pmin: min, pmax: max };
    case 'area':
      return { amin: min, amax: max };
    case 'ppm2':
      return { ppmin: min, ppmax: max };
  }
}

/** The values a slider works on: the column of every listing that has it. */
export function rangeValues(rows: readonly ListingRow[], name: RangeName): number[] {
  const { column } = RANGES[name];
  return rows.flatMap((row) => row[column] ?? []);
}

export type RangeDomain = { min: number; max: number; step: number };

/**
 * The ends of a slider: the 1st and the 99th percentile of the values, widened to whole steps,
 * so a few extreme listings do not squeeze the rest into a corner. The top stop means "no limit".
 * Null when there is nothing to measure.
 */
export function rangeDomain(values: readonly number[], step: number): RangeDomain | null {
  const low = percentile(values, 0.01);
  const high = percentile(values, 0.99);
  if (low === null || high === null) {
    return null;
  }
  const min = Math.floor(low / step) * step;
  const max = Math.max(Math.ceil(high / step) * step, min + step);
  return { min, max, step };
}

/**
 * The ends of the three sliders. They are measured on the listings that are not outliers,
 * whatever the filters say, so the sliders keep their scale while the filters change.
 */
export function rangeDomains(rows: readonly ListingRow[]): Record<RangeName, RangeDomain | null> {
  const normal = rows.filter((row) => !isOutlier(row));
  const domainOf = (name: RangeName) => rangeDomain(rangeValues(normal, name), RANGES[name].step);
  return { price: domainOf('price'), area: domainOf('area'), ppm2: domainOf('ppm2') };
}

/**
 * How many values fall in each of `bins` equal slices of the domain. Values beyond an end are
 * counted in the slice at that end, as the slider's last stops stand for "and beyond".
 */
export function histogram(values: readonly number[], domain: RangeDomain, bins: number): number[] {
  const counts = Array.from({ length: bins }, () => 0);
  const width = (domain.max - domain.min) / bins;
  for (const value of values) {
    const bin = Math.min(Math.max(Math.floor((value - domain.min) / width), 0), bins - 1);
    counts[bin] = (counts[bin] ?? 0) + 1;
  }
  return counts;
}
