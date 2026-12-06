import { describe, expect, it } from 'vitest';
import { displayPrice } from './price';

describe('displayPrice', () => {
  it('shows the rent plus the building fees, and keeps both parts', () => {
    expect(
      displayPrice({
        price: 1_700_000,
        currency: 'CLP',
        price_clp: 1_700_000,
        common_expenses_clp: 166_000,
        total_clp: 1_866_000,
      }),
    ).toEqual({ main: '$1.866.000', original: null, rent: '$1.700.000', fee: '$166.000' });
  });

  it('shows the rent alone for a listing that states no building fees', () => {
    expect(
      displayPrice({
        price: 1_866_000,
        currency: 'CLP',
        price_clp: 1_866_000,
        common_expenses_clp: null,
        total_clp: 1_866_000,
      }),
    ).toEqual({ main: '$1.866.000', original: null, rent: '$1.866.000', fee: null });
  });

  it('shows a UF rent in pesos with the fee on top, and keeps the published rent', () => {
    expect(
      displayPrice({
        price: 45,
        currency: 'CLF',
        price_clp: 1_866_035,
        common_expenses_clp: 166_000,
        total_clp: 2_032_035,
      }),
    ).toEqual({
      main: '$2.032.035',
      original: 'UF 45,00',
      rent: '$1.866.035',
      fee: '$166.000',
    });
  });

  it('keeps the published UF rent of a listing without building fees', () => {
    expect(
      displayPrice({
        price: 26,
        currency: 'CLF',
        price_clp: 1_078_154,
        common_expenses_clp: null,
        total_clp: 1_078_154,
      }),
    ).toEqual({ main: '$1.078.154', original: 'UF 26,00', rent: '$1.078.154', fee: null });
  });

  it('shows a dollar rent in pesos and keeps the published rent', () => {
    expect(
      displayPrice({
        price: 1650,
        currency: 'USD',
        price_clp: 1_693_065,
        common_expenses_clp: 250_000,
        total_clp: 1_943_065,
      }),
    ).toEqual({
      main: '$1.943.065',
      original: 'US$1.650',
      rent: '$1.693.065',
      fee: '$250.000',
    });
  });

  it('falls back to the published rent when there is no rate', () => {
    // Without a rate the view has no rent in pesos, so no fee it can believe and no total.
    expect(
      displayPrice({
        price: 26,
        currency: 'CLF',
        price_clp: null,
        common_expenses_clp: null,
        total_clp: null,
      }),
    ).toEqual({ main: 'UF 26,00', original: null, rent: null, fee: null });
  });

  it('has nothing to show for a listing without a price', () => {
    expect(
      displayPrice({
        price: null,
        currency: null,
        price_clp: null,
        common_expenses_clp: null,
        total_clp: null,
      }),
    ).toEqual({ main: null, original: null, rent: null, fee: null });
  });
});
