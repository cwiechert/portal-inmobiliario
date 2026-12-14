// The words for a filter that is set: on the chips under the bar and inside the range popovers.
import {
  activeGroups,
  BEDS,
  type FilterGroup,
  type Filters,
  NEW_DAYS,
  type RangeName,
} from '@/domain/filters';
import { en } from '@/i18n/en';
import { formatArea, formatClp, formatInteger, formatPerM2 } from '@/lib/format';

export const RANGE_NAME: Record<RangeName, string> = {
  price: en.filters.price,
  area: en.filters.area,
  ppm2: en.filters.ppm2,
  days: en.filters.days,
};

export const RANGE_FORMAT: Record<RangeName, (value: number) => string> = {
  price: formatClp,
  area: formatArea,
  ppm2: formatPerM2,
  days: (value) => en.filters.daysCount(formatInteger(value)),
};

/** `$1.000.000 to $2.000.000`, `from 50 m²`, `up to $20.000/m²`, or `Any` without bounds. */
export function rangeText(name: RangeName, min: number | null, max: number | null): string {
  const format = RANGE_FORMAT[name];
  if (min !== null && max !== null) {
    return en.filters.range.between(format(min), format(max));
  }
  if (min !== null) {
    return en.filters.range.from(format(min));
  }
  return max === null ? en.filters.range.any : en.filters.range.upTo(format(max));
}

/**
 * A range that is set, as its chip says it: `Price: up to $2.000.000`, and for the days
 * `3 to 30 days on market`.
 */
export function rangeChip(name: RangeName, min: number | null, max: number | null): string {
  if (name === 'days') {
    const { days } = en.filters.chips;
    if (min !== null && max !== null) {
      return days.between(formatInteger(min), formatInteger(max));
    }
    if (min !== null) {
      return days.from(formatInteger(min));
    }
    if (max !== null) {
      return days.upTo(formatInteger(max));
    }
  }
  return en.filters.chips.range(RANGE_NAME[name], rangeText(name, min, max));
}

/** `2, 3, 5+`: the chosen bedroom counts in order, each once. */
export function bedsText(beds: Filters['beds']): string {
  const most = BEDS[BEDS.length - 1];
  return BEDS.filter((count) => beds.includes(count))
    .map((count) => en.filters.bedsChip(formatInteger(count), count === most))
    .join(', ');
}

export type Chip = { group: FilterGroup; label: string };

/** One chip per control that is set, in the order of the bar. */
export function filterChips(filters: Filters): Chip[] {
  const { chips } = en.filters;
  const labels: Record<FilterGroup, () => string> = {
    q: () => chips.text(filters.q.trim()),
    type: () => chips.type(en.filters.types[filters.type ?? 'apartment']),
    price: () => rangeChip('price', filters.pmin, filters.pmax),
    beds: () => chips.beds(bedsText(filters.beds)),
    baths: () => chips.baths(formatInteger(filters.baths ?? 0)),
    area: () => rangeChip('area', filters.amin, filters.amax),
    ppm2: () => rangeChip('ppm2', filters.ppmin, filters.ppmax),
    furn: () => en.filters.furnished[filters.furn ?? 'yes'],
    days: () => rangeChip('days', filters.dmin, filters.dmax),
    fresh: () => chips.fresh(formatInteger(NEW_DAYS)),
    mine: () => chips.mine[filters.mine ?? 'all'],
    outl: () => chips.outliers,
    zone: () => chips.zone,
  };
  return activeGroups(filters).map((group) => ({ group, label: labels[group]() }));
}
