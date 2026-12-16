// The filters of the column next to the map (design 4.8). A filter that is not set lets every listing
// through; once it is set, a listing that lacks the value it looks at does not match.
// The names are the keys of the URL, where the filters live (state/urlState.ts).
import type { ListingRow, Operation } from '@/data/schema';
import { percentile } from '@/lib/stats';
import { fold } from '@/lib/text';
import { inMineView, type Marks, type Mine } from './marks';
import { amountOf, type Money, moneyFactor, OWN_MONEY, perM2Of } from './price';
import { CUTS, hasCut } from './priceHistory';
import { isOutlier } from './quality';
import { isInside, type Zone } from './zone';

/** The choices of bedrooms; the last one means "5 or more". */
export const BEDS = [1, 2, 3, 4, 5] as const;
/** "At least" this many bathrooms. */
export const BATHS = [1, 2, 3, 4] as const;
export const FURNISHED = ['yes', 'no'] as const;
export const TYPES = ['apartment', 'house'] as const;

export type Filters = {
  /** Words that must all be in the title, or a listing id. */
  q: string;
  /** Null shows both types. */
  type: (typeof TYPES)[number] | null;
  /**
   * Price, both ends included, in the money of the mode (`amountOf`): what a month of a rent
   * costs in pesos (the rent plus the building fees), or the price of a sale in UF. In `cur`
   * when that is set.
   */
  pmin: number | null;
  pmax: number | null;
  /**
   * The other money, when the price range is set in it: UF for a rent, pesos for a sale, at the
   * UF of today. Null is the mode's own. It is no filter (it changes what the bounds mean, not
   * which listings pass), and the checks read the bounds in the mode's own money: give them
   * `inOwnMoney(filters, …)`.
   */
  cur: Money | null;
  beds: readonly (typeof BEDS)[number][];
  baths: (typeof BATHS)[number] | null;
  /** Area in m². */
  amin: number | null;
  amax: number | null;
  /** That price per m², in the same unit. */
  ppmin: number | null;
  ppmax: number | null;
  furn: (typeof FURNISHED)[number] | null;
  /** At least this much below the highest price it was seen at, in percent (`priceCutOf`). */
  cut: (typeof CUTS)[number] | null;
  /** Days on the market, both ends included; a listing without a known date never matches. */
  dmin: number | null;
  dmax: number | null;
  /** True shows only the listings with the tag New (`isNew`). */
  fresh: boolean;
  /**
   * The view of the user's marks (domain/marks.ts). Null is the everyday one: the listings that
   * are listed and were not discarded.
   */
  mine: Mine | null;
  /** True shows the outliers too (domain/quality.ts); they are hidden by default. */
  outl: boolean;
  /** The shape drawn on the map. */
  zone: Zone | null;
};

export const NO_FILTERS: Filters = {
  q: '',
  type: null,
  pmin: null,
  pmax: null,
  cur: null,
  beds: [],
  baths: null,
  amin: null,
  amax: null,
  ppmin: null,
  ppmax: null,
  furn: null,
  cut: null,
  dmin: null,
  dmax: null,
  fresh: false,
  mine: null,
  outl: false,
  zone: null,
};

/** One control of the filters; a range counts as one. */
export const FILTER_GROUPS = [
  'q',
  'type',
  'price',
  'beds',
  'baths',
  'area',
  'ppm2',
  'furn',
  'cut',
  'days',
  'fresh',
  'mine',
  'outl',
  'zone',
] as const;
export type FilterGroup = (typeof FILTER_GROUPS)[number];

/**
 * The filters with a slider: what they read from a listing (null when it does not have it),
 * their URL keys and the slider's step, which follows the figures of each mode: pesos for the
 * rents, UF for the sales. `ends` are the ends of a slider that are not measured on the listings.
 */
export const RANGES = {
  price: {
    of: amountOf,
    min: 'pmin',
    max: 'pmax',
    step: { rent: 50_000, sale: 250 },
    ends: null,
  },
  area: {
    of: (row: ListingRow) => row.area_m2,
    min: 'amin',
    max: 'amax',
    step: { rent: 5, sale: 5 },
    ends: null,
  },
  ppm2: {
    of: perM2Of,
    min: 'ppmin',
    max: 'ppmax',
    step: { rent: 500, sale: 1 },
    ends: null,
  },
  // Half of the listings are under a month old and a few are years old: measured ends would
  // leave less than a pixel per day. Three months keep every day within reach of the pointer;
  // a longer time is typed in the fields.
  days: {
    of: (row: ListingRow) => (isUndated(row) ? null : row.days_on_market),
    min: 'dmin',
    max: 'dmax',
    step: { rent: 1, sale: 1 },
    ends: [0, 90],
  },
} as const;
export type RangeName = keyof typeof RANGES;

/**
 * The step of the price range in the other money (`Filters.cur`): a whole UF of a rent, ten
 * million pesos of a sale (some UF 250, its step in UF).
 */
const OTHER_PRICE_STEP: Record<Operation, number> = { rent: 1, sale: 10_000_000 };

/** What a bound becomes in the other money is rounded to this: whole UF, or ten thousand pesos. */
const BOUND_ROUNDING: Record<Money, number> = { clp: 10_000, uf: 1 };

/**
 * The filters with the bounds of the price in the mode's own money, which is what the checks
 * read: those typed in the other money divided by its factor (`moneyFactor`), unrounded. Without
 * the UF of today they cannot be read, and the price lets every listing through until it comes.
 * The same object when there is nothing to change.
 */
export function inOwnMoney<T extends Filters>(
  filters: T,
  operation: Operation,
  ufClp: number | null,
): T {
  if (filters.cur === null) {
    return filters;
  }
  const factor = moneyFactor(operation, filters.cur, ufClp);
  const own = (bound: number | null) => (bound === null || factor === null ? null : bound / factor);
  return { ...filters, cur: null, pmin: own(filters.pmin), pmax: own(filters.pmax) };
}

/**
 * The change of filters that sets the price range in `money`: its bounds are taken there at the
 * UF of today and rounded (`BOUND_ROUNDING`), or let go without it.
 */
export function priceInMoney(
  filters: Pick<Filters, 'cur' | 'pmin' | 'pmax'>,
  operation: Operation,
  money: Money,
  ufClp: number | null,
): Pick<Filters, 'cur' | 'pmin' | 'pmax'> {
  const own = OWN_MONEY[operation];
  const from = moneyFactor(operation, filters.cur ?? own, ufClp);
  const to = moneyFactor(operation, money, ufClp);
  const unit = BOUND_ROUNDING[money];
  const moved = (bound: number | null) =>
    bound === null || from === null || to === null
      ? null
      : Math.round(((bound / from) * to) / unit) * unit;
  return {
    cur: money === own ? null : money,
    pmin: moved(filters.pmin),
    pmax: moved(filters.pmax),
  };
}

/** A listing whose date is not known: it has no days on the market to filter by. */
export function isUndated(row: Pick<ListingRow, 'listed_date_source' | 'days_on_market'>): boolean {
  return row.listed_date_source === 'unknown' || row.days_on_market === null;
}

/** A listing is new for this many days on the market. */
export const NEW_DAYS = 3;

/**
 * Listed now, with a known date of `NEW_DAYS` days ago at most. It is what the tag New says, and
 * what the filter of the new ones keeps.
 */
export function isNew(
  row: Pick<ListingRow, 'listed_date_source' | 'days_on_market' | 'delisted_at'>,
): boolean {
  return row.delisted_at === null && !isUndated(row) && (row.days_on_market ?? 0) <= NEW_DAYS;
}

type Check = (row: ListingRow) => boolean;

const MOST_BEDS = BEDS[BEDS.length - 1];
/** The bedrooms of a choice of `BEDS`. */
export const hasBeds = ({ bedrooms }: ListingRow, count: (typeof BEDS)[number]) =>
  bedrooms !== null && (count === MOST_BEDS ? bedrooms >= count : bedrooms === count);
const hasBaths = ({ bathrooms }: ListingRow, atLeast: (typeof BATHS)[number]) =>
  bathrooms !== null && bathrooms >= atLeast;
export const isFurnished = (row: ListingRow, furn: (typeof FURNISHED)[number]) =>
  row.furnished === (furn === 'yes');

function inRange(value: number | null, min: number | null, max: number | null): boolean {
  if (min === null && max === null) {
    return true;
  }
  return value !== null && (min === null || value >= min) && (max === null || value <= max);
}

/**
 * The title of a row as the search reads it, folded once per row and not once per letter typed:
 * with the 15,500 sales that alone is half a second a letter on a slow phone.
 */
const foldedTitles = new WeakMap<ListingRow, string>();
function foldedTitle(row: ListingRow): string | null {
  if (row.title === null) {
    return null;
  }
  let folded = foldedTitles.get(row);
  if (folded === undefined) {
    folded = fold(row.title);
    foldedTitles.set(row, folded);
  }
  return folded;
}

/** The checks a listing must pass; `skip` leaves one control out. */
function checksFor(filters: Filters, marks: Marks, skip?: FilterGroup): Check[] {
  const checks = new Map<FilterGroup, Check>();
  // Always there: without a view chosen it keeps the listed ones that were not discarded.
  checks.set('mine', (row) => inMineView(row, marks.get(row.id), filters.mine));

  const text = filters.q.trim();
  if (text !== '') {
    const terms = fold(text).split(/\s+/);
    const id = text.toLowerCase();
    checks.set('q', (row) => {
      if (row.id.toLowerCase() === id) {
        return true;
      }
      const title = foldedTitle(row);
      return title !== null && terms.every((term) => title.includes(term));
    });
  }

  if (filters.cur !== null && (filters.pmin !== null || filters.pmax !== null)) {
    throw new Error('The price bounds are in another money: check inOwnMoney(filters, …)');
  }
  for (const name of Object.keys(RANGES) as RangeName[]) {
    const range = RANGES[name];
    const min = filters[range.min];
    const max = filters[range.max];
    if (min !== null || max !== null) {
      checks.set(name, (row) => inRange(range.of(row), min, max));
    }
  }

  const { type, beds, baths, furn, cut, zone } = filters;
  if (type !== null) {
    checks.set('type', (row) => row.property_type === type);
  }
  if (beds.length > 0) {
    checks.set('beds', (row) => beds.some((count) => hasBeds(row, count)));
  }
  if (baths !== null) {
    checks.set('baths', (row) => hasBaths(row, baths));
  }
  if (furn !== null) {
    checks.set('furn', (row) => isFurnished(row, furn));
  }
  if (cut !== null) {
    checks.set('cut', (row) => hasCut(row, cut));
  }
  if (filters.fresh) {
    checks.set('fresh', isNew);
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

/**
 * The listings that pass every filter, in the order given. `rows` are all the loaded ones, the
 * no longer listed among them, and `marks` what the user made of them: the view of the marks
 * decides which of the two kinds show. With `skip`, that control is ignored: the histogram
 * behind a slider shows the listings chosen by all the other filters.
 */
export function applyFilters(
  rows: readonly ListingRow[],
  filters: Filters,
  marks: Marks,
  skip?: FilterGroup,
): ListingRow[] {
  const checks = checksFor(filters, marks, skip);
  return rows.filter((row) => checks.every((check) => check(row)));
}

/** How many listings each choice of a filter would leave, in the order of the choices. */
export type ChoiceCounts = {
  type: number[];
  beds: number[];
  baths: number[];
  furn: number[];
  cut: number[];
  fresh: number;
};

/**
 * What the buttons of the filters say: how many listings there are behind each choice, taken
 * alone, among those that every other filter keeps.
 */
export function choiceCounts(
  rows: readonly ListingRow[],
  filters: Filters,
  marks: Marks,
): ChoiceCounts {
  const counts = <T>(
    group: FilterGroup,
    choices: readonly T[],
    fits: (row: ListingRow, choice: T) => boolean,
  ) => {
    const others = applyFilters(rows, filters, marks, group);
    return choices.map((choice) => others.filter((row) => fits(row, choice)).length);
  };
  return {
    type: counts('type', TYPES, (row, type) => row.property_type === type),
    beds: counts('beds', BEDS, hasBeds),
    baths: counts('baths', BATHS, hasBaths),
    furn: counts('furn', FURNISHED, isFurnished),
    cut: counts('cut', CUTS, hasCut),
    fresh: applyFilters(rows, filters, marks, 'fresh').filter(isNew).length,
  };
}

/**
 * The listings a view of the marks is about, before any other filter: what its count is "of".
 * For the everyday view that is every listed one, the discarded and the outliers too, which the
 * results say they hide.
 */
export function viewBase(
  rows: readonly ListingRow[],
  marks: Marks,
  mine: Mine | null,
): ListingRow[] {
  return rows.filter((row) =>
    mine === null ? row.delisted_at === null : inMineView(row, marks.get(row.id), mine),
  );
}

/** The controls that are set, in the order of `FILTER_GROUPS`. */
export function activeGroups(filters: Filters): FilterGroup[] {
  const set: Record<FilterGroup, boolean> = {
    q: filters.q.trim() !== '',
    type: filters.type !== null,
    price: filters.pmin !== null || filters.pmax !== null,
    beds: filters.beds.length > 0,
    baths: filters.baths !== null,
    area: filters.amin !== null || filters.amax !== null,
    ppm2: filters.ppmin !== null || filters.ppmax !== null,
    furn: filters.furn !== null,
    cut: filters.cut !== null,
    days: filters.dmin !== null || filters.dmax !== null,
    fresh: filters.fresh,
    mine: filters.mine !== null,
    outl: filters.outl,
    zone: filters.zone !== null,
  };
  return FILTER_GROUPS.filter((group) => set[group]);
}

/** How many outliers the other filters let through: the ones hidden, or shown, by `outl`. */
export function countOutliers(rows: readonly ListingRow[], filters: Filters, marks: Marks): number {
  return applyFilters(rows, filters, marks, 'outl').filter(isOutlier).length;
}

/** How many listings the days range can never match, among those the other filters keep. */
export function countUndated(rows: readonly ListingRow[], filters: Filters, marks: Marks): number {
  return applyFilters(rows, filters, marks, 'days').filter(isUndated).length;
}

/**
 * How many discarded listings the everyday view hides, among those the other filters keep.
 * None in any other view: each of them says what it shows.
 */
export function countDiscarded(
  rows: readonly ListingRow[],
  filters: Filters,
  marks: Marks,
): number {
  return filters.mine === null
    ? applyFilters(rows, { ...filters, mine: 'discarded' }, marks).length
    : 0;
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
    case 'days':
      return { dmin: min, dmax: max };
  }
}

/** The values a slider works on: what the range reads from every listing that has it. */
export function rangeValues(rows: readonly ListingRow[], name: RangeName): number[] {
  return rows.flatMap((row) => RANGES[name].of(row) ?? []);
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
 * The ends of the sliders. They are measured on the listed ones that are not outliers,
 * whatever the filters and the marks say, so the sliders keep their scale while those change. A
 * range with `ends` of its own takes those, as long as some listing has the value. `rows` are
 * all rents or all sales, which `operation` says. The price is in `money` (its figures by the
 * factor of `moneyFactor`, which `ufClp` gives: null without it).
 */
export function rangeDomains(
  rows: readonly ListingRow[],
  operation: Operation,
  money: Money = OWN_MONEY[operation],
  ufClp: number | null = null,
): Record<RangeName, RangeDomain | null> {
  const normal = rows.filter((row) => row.delisted_at === null && !isOutlier(row));
  const factor = moneyFactor(operation, money, ufClp);
  const domainOf = (name: RangeName): RangeDomain | null => {
    const { ends } = RANGES[name];
    if (name === 'price' && money !== OWN_MONEY[operation]) {
      return factor === null
        ? null
        : rangeDomain(
            rangeValues(normal, name).map((value) => value * factor),
            OTHER_PRICE_STEP[operation],
          );
    }
    const step = RANGES[name].step[operation];
    const values = rangeValues(normal, name);
    if (ends === null || values.length === 0) {
      return rangeDomain(values, step);
    }
    return { min: ends[0], max: ends[1], step };
  };
  return {
    price: domainOf('price'),
    area: domainOf('area'),
    ppm2: domainOf('ppm2'),
    days: domainOf('days'),
  };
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
