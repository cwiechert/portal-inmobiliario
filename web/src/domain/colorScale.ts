// The colour of a listing: how dear its m² is among the listings of its kind. Five steps that
// each hold a fifth of them, so a step says the same of a rent and of a sale ("among the
// dearest fifth"). The map, the rows and the bars of the filter of the price per m² share it.
import type { ListingRow } from '@/data/schema';
import { percentile } from '@/lib/stats';
import type { Filters } from './filters';
import { perM2Of } from './price';
import { isOutlier } from './quality';

/** From the cheapest m² (1) to the dearest (5): the `--heat-N` colours of index.css. */
export const HEAT_LEVELS = [1, 2, 3, 4, 5] as const;
export type HeatLevel = (typeof HEAT_LEVELS)[number];

/** The four limits between the five steps, per m² (`perM2Of`), from the lowest up. */
export type HeatScale = readonly number[];

/**
 * The limits, measured on the listed ones that are not outliers, of the type chosen when one
 * is: an apartment is compared with the apartments. No other filter changes them, so a listing
 * keeps its colour while the rest of the filters move. Null when there is nothing to measure.
 */
export function heatScale(rows: readonly ListingRow[], type: Filters['type']): HeatScale | null {
  const values = rows.flatMap((row) =>
    row.delisted_at === null && !isOutlier(row) && (type === null || row.property_type === type)
      ? (perM2Of(row) ?? [])
      : [],
  );
  return values.length === 0
    ? null
    : HEAT_LEVELS.slice(1).map(
        (level) => percentile(values, (level - 1) / HEAT_LEVELS.length) ?? 0,
      );
}

/** The step of a price per m²; null when it is not known, or there is no scale. */
export function heatLevel(perM2: number | null, scale: HeatScale | null): HeatLevel | null {
  if (perM2 === null || scale === null) {
    return null;
  }
  const limitsBelow = scale.filter((limit) => perM2 > limit).length;
  return HEAT_LEVELS[limitsBelow] ?? null;
}
