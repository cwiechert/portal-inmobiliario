import { describe, expect, it } from 'vitest';
import { type Spec, shownSpecs, totalAreaText } from './specs';

describe('shownSpecs', () => {
  it("leaves out the building fees in the price and keeps the rest in the page's order", () => {
    const page: Spec[] = [
      ['Superficie total', '123 m²'],
      ['Gastos comunes', '285.000 CLP'],
      ['Dormitorios', '4'],
      ['Amoblado', 'No'],
    ];
    expect(shownSpecs(page, true)).toEqual([
      ['Superficie total', '123 m²'],
      ['Dormitorios', '4'],
      ['Amoblado', 'No'],
    ]);
  });

  it('keeps building fees that are not in the price: no other place says them', () => {
    const page: Spec[] = [
      ['Superficie total', '425 m²'],
      ['Gastos comunes', '78.000 CLP'],
    ];
    expect(shownSpecs(page, false)).toEqual(page);
  });

  it('keeps a pair as stated: one without a text, and one that only mentions the fees', () => {
    const page: Spec[] = [
      ['Orientación', ''],
      ['Gastos comunes incluidos', 'Sí'],
      ['Observaciones', 'Gastos comunes'],
    ];
    expect(shownSpecs(page, true)).toEqual(page);
  });

  it('is empty for a page that states nothing, or nothing but the fees', () => {
    expect(shownSpecs([], true)).toEqual([]);
    expect(shownSpecs([['Gastos comunes', '285.000 CLP']], true)).toEqual([]);
  });

  it('leaves the list it was given as it was', () => {
    const page: Spec[] = [
      ['Gastos comunes', '285.000 CLP'],
      ['Baños', '3'],
    ];
    shownSpecs(page, true);
    expect(page).toHaveLength(2);
  });
});

describe('totalAreaText', () => {
  it('is what the page states, in its words, also when the card has a figure', () => {
    const page: Spec[] = [
      ['Superficie total', '1.040 m²'],
      ['Superficie útil', '570 m²'],
    ];
    expect(totalAreaText(page, null)).toBe('1.040 m²');
    expect(totalAreaText(page, 600)).toBe('1.040 m²');
    expect(totalAreaText([['Superficie total', ' 546,76 m² ']], null)).toBe('546,76 m²');
  });

  it("is the card's when the page states none, or states the name without a text", () => {
    expect(totalAreaText([], 1040)).toBe('1.040 m²');
    expect(totalAreaText([['Superficie total', ' ']], 72)).toBe('72 m²');
  });

  it('is nothing when neither has it', () => {
    expect(totalAreaText([['Superficie útil', '570 m²']], null)).toBeNull();
  });
});
