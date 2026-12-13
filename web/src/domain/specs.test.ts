import { describe, expect, it } from 'vitest';
import { type Spec, shownSpecs } from './specs';

describe('shownSpecs', () => {
  it("leaves out the building fees and keeps the rest in the page's order", () => {
    const page: Spec[] = [
      ['Superficie total', '123 m²'],
      ['Gastos comunes', '285.000 CLP'],
      ['Dormitorios', '4'],
      ['Amoblado', 'No'],
    ];
    expect(shownSpecs(page)).toEqual([
      ['Superficie total', '123 m²'],
      ['Dormitorios', '4'],
      ['Amoblado', 'No'],
    ]);
  });

  it('keeps a pair as stated: one without a text, and one that only mentions the fees', () => {
    const page: Spec[] = [
      ['Orientación', ''],
      ['Gastos comunes incluidos', 'Sí'],
      ['Observaciones', 'Gastos comunes'],
    ];
    expect(shownSpecs(page)).toEqual(page);
  });

  it('is empty for a page that states nothing, or nothing but the fees', () => {
    expect(shownSpecs([])).toEqual([]);
    expect(shownSpecs([['Gastos comunes', '100 CLP']])).toEqual([]);
  });

  it('leaves the list it was given as it was', () => {
    const page: Spec[] = [
      ['Gastos comunes', '285.000 CLP'],
      ['Baños', '3'],
    ];
    shownSpecs(page);
    expect(page).toHaveLength(2);
  });
});
