// How the price of a listing has moved since the pipeline first saw it: the price cut, which is
// one rule for its tag, its filter and the analysis, and the steps of its history. Every version
// is in today's money (price_history_v converts them at the rates of the day), so a price in UF
// that stays the same is no change, whatever the UF does.
import type { Currency, ListingRow, Operation, PriceVersion } from '@/data/schema';

/** "At least" this much below the highest price, in percent; the first is what counts as a cut. */
export const CUTS = [1, 5, 10] as const;

/**
 * How far a listing is below the highest price it was seen at, in percent: 5.3 for one that
 * went from 100 to 94.7. Null for less than 1%, which a change of currency alone can give, and
 * for a project: its price is the lowest of its homes, so a change is not one home's.
 */
export function priceCutOf(
  row: Pick<ListingRow, 'drop_from_peak_pct' | 'is_project'>,
): number | null {
  const below = -(row.drop_from_peak_pct ?? 0);
  return row.is_project || below < CUTS[0] ? null : below;
}

/** Whether a listing was cut by at least that much. */
export function hasCut(
  row: Parameters<typeof priceCutOf>[0],
  atLeast: (typeof CUTS)[number],
): boolean {
  return (priceCutOf(row) ?? 0) >= atLeast;
}

/** A price a listing had, from when it was first seen at it. */
export type PriceStep = {
  at: string;
  /** As published. */
  price: number;
  currency: Currency;
  /** In the money of its mode, today: pesos for a rent, UF for a sale. Null without a rate. */
  amount: number | null;
  /** What it moved from the step before, in percent; null for the first one. */
  change: number | null;
};

/**
 * The steps of a history, oldest first. A listing has a version for every change of its card (a
 * title, a number of rooms): those that keep the price are not a step.
 */
export function priceSteps(versions: readonly PriceVersion[], operation: Operation): PriceStep[] {
  const steps: PriceStep[] = [];
  let before: PriceVersion | undefined;
  for (const version of [...versions].sort((a, b) => (a.version < b.version ? -1 : 1))) {
    const { price, currency } = version;
    if (
      price === null ||
      currency === null ||
      (price === before?.price && currency === before.currency)
    ) {
      continue;
    }
    const from = before?.price_clp ?? null;
    const to = version.price_clp;
    steps.push({
      at: version.version,
      price,
      currency,
      amount: operation === 'rent' ? to : version.price_uf,
      change: from === null || to === null || from <= 0 ? null : (to / from - 1) * 100,
    });
    before = version;
  }
  return steps;
}

/** A naive timestamp of the database as a number: only the time between two of them counts. */
function timeOf(timestamp: string): number {
  return Date.parse(`${timestamp.slice(0, 19)}Z`);
}

/** The line fills the height of its box with this share of the highest price, or with more. */
const LEAST_SPAN = 0.2;

/**
 * The line of a history in a box of 100 by 100, as the path of an SVG: level while a price holds,
 * and up to `end`, when the listing was last seen. The top is the highest price and the bottom
 * 20% less, or the lowest price when that is lower still: a cut of 1% looks like one, and not
 * like a fall to nothing. Null when there is nothing to draw.
 */
export function stepLine(steps: readonly PriceStep[], end: string): string | null {
  const points = steps.flatMap(({ at, amount }) =>
    amount === null ? [] : [{ time: timeOf(at), amount }],
  );
  const [first] = points;
  const last = timeOf(end);
  if (!first || points.length < 2 || !(last > first.time)) {
    return null;
  }
  const amounts = points.map(({ amount }) => amount);
  const top = Math.max(...amounts);
  const bottom = Math.min(...amounts, top * (1 - LEAST_SPAN));
  const x = (time: number) => round(((time - first.time) / (last - first.time)) * 100);
  const y = (amount: number) => round(((top - amount) / (top - bottom)) * 100);
  const [, ...later] = points;
  const moves = later.map(({ time, amount }) => `H${x(time)} V${y(amount)}`);
  return [`M0 ${y(first.amount)}`, ...moves, 'H100'].join(' ');
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
