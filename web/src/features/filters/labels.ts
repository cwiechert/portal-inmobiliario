// The words for a range of the filters: its name, and the bounds that are set.
import type { Operation } from '@/data/schema';
import type { RangeName } from '@/domain/filters';
import { formatAmount, formatMoney, type Money, OWN_MONEY } from '@/domain/price';
import { en } from '@/i18n/en';
import { formatArea, formatInteger } from '@/lib/format';

export const RANGE_NAME: Record<RangeName, string> = {
  price: en.filters.price,
  area: en.filters.area,
  ppm2: en.filters.ppm2,
  days: en.filters.days,
};

/**
 * A bound of a range next to its name, so the one of a price per m² is the price alone. The
 * price is in `money` (`Filters.cur`), the price per m² always in the mode's own.
 */
function boundText(name: RangeName, value: number, operation: Operation, money?: Money): string {
  switch (name) {
    case 'price':
      return formatMoney(value, money ?? OWN_MONEY[operation]);
    case 'ppm2':
      return formatAmount(value, operation);
    case 'area':
      return formatArea(value);
    case 'days':
      return en.filters.daysCount(formatInteger(value));
  }
}

/** The same where the name is not next to it: `$20.000/m²`. */
export function boundTextAlone(
  name: RangeName,
  value: number,
  operation: Operation,
  money?: Money,
): string {
  const text = boundText(name, value, operation, money);
  return name === 'ppm2' ? `${text}/m²` : text;
}

/** `$1.000.000 to $2.000.000`, `from UF 8.000`, `up to 30 days`, or `Any` without bounds. */
export function rangeText(
  name: RangeName,
  min: number | null,
  max: number | null,
  operation: Operation,
  money?: Money,
): string {
  const format = (value: number) => boundText(name, value, operation, money);
  const { range } = en.filters;
  if (min !== null && max !== null) {
    return range.between(format(min), format(max));
  }
  if (min !== null) {
    return range.from(format(min));
  }
  if (max !== null) {
    return range.upTo(format(max));
  }
  return name === 'ppm2' ? range.anyColoured : range.any;
}
