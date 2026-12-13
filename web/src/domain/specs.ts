/** A specification of a listing's page: its name and its text, both as the page states them. */
export type Spec = readonly [name: string, text: string];

/**
 * The name the portal's pages give the building fees among their specifications
 * (`["Gastos comunes", "350.000 CLP"]`), which is where the pipeline reads them.
 */
const FEE_SPEC = 'Gastos comunes';

/**
 * The specifications an open listing lists: the page's pairs in its order and in its words,
 * without the building fees, which the listing shows with its price.
 */
export function shownSpecs(specs: readonly Spec[]): Spec[] {
  return specs.filter(([name]) => name !== FEE_SPEC);
}
