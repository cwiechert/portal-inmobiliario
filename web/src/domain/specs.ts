/** A specification of a listing's page: its name and its text, both as the page states them. */
export type Spec = readonly [name: string, text: string];

/**
 * The name the portal's pages give the building fees among their specifications
 * (`["Gastos comunes", "350.000 CLP"]`), which is where the pipeline reads them.
 */
const FEE_SPEC = 'Gastos comunes';

/** The name of the total area, which for a house is its land (`["Superficie total", "425 m²"]`). */
const TOTAL_AREA_SPEC = 'Superficie total';

/**
 * The land of a house, as a text to show: the total area its page states, in the page's words.
 * Null when the page states none. What is stated there is not always a land (a page may say
 * less than the built area), so nothing is computed from it.
 */
export function statedLand(specs: readonly Spec[]): string | null {
  const text = specs.find(([name]) => name === TOTAL_AREA_SPEC)?.[1].trim();
  return text ? text : null;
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
