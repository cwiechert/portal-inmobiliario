import { formatArea } from '@/lib/format';

/** A specification of a listing's page: its name and its text, both as the page states them. */
export type Spec = readonly [name: string, text: string];

/**
 * The name the portal's pages give the building fees among their specifications
 * (`["Gastos comunes", "350.000 CLP"]`), which is where the pipeline reads them.
 */
const FEE_SPEC = 'Gastos comunes';

/** The name of the total area, which for a house is its land (`["Superficie total", "425 m²"]`). */
const TOTAL_AREA_SPEC = 'Superficie total';

/** What a page states under that name, in its words. Null when it states nothing there. */
export function stated(specs: readonly Spec[], name: string): string | null {
  return specs.find(([other]) => other === name)?.[1].trim() || null;
}

/**
 * The total area, as a text to show; for a house, its land. The page states it, and the card
 * almost never does: `onCard`, the card's figure, is for a page that says nothing of it. What a
 * page states is not always a land (it may be less than the built area), so nothing is computed
 * from it.
 */
export function totalAreaText(specs: readonly Spec[], onCard: number | null): string | null {
  return stated(specs, TOTAL_AREA_SPEC) ?? (onCard === null ? null : formatArea(onCard));
}

/**
 * The specifications an open listing lists: the page's pairs in its order and in its words. The
 * building fees are left out only when they are in the price (`feeInPrice`), which says them
 * already. A page may state a fee that does not count (under 2% of the rent, as houses often
 * have, or a filler such as "0 CLP"): this is then the only place that says it.
 */
export function shownSpecs(specs: readonly Spec[], feeInPrice: boolean): Spec[] {
  return specs.filter(([name]) => !(feeInPrice && name === FEE_SPEC));
}
