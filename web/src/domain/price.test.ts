import { describe, expect, it } from 'vitest';
import {
  amountOf,
  displayPrice,
  formatAmount,
  formatMoney,
  formatPerM2,
  moneyFactor,
  perM2Of,
  perM2Text,
} from './price';
import { listing } from './testListing';

/** An ordinary rent: one home, whose page was read. */
const READ = {
  operation: 'rent' as const,
  page_read_at: '2026-12-04T08:21:47',
  is_project: false,
  // Nothing of a rent is read from its price in UF.
  price_uf: null,
};
const PLAIN = { inPesos: null, feeUnread: false, lowest: false };

describe('the price of a listing and its price per m²', () => {
  const figures = {
    total_clp: 866_669_705,
    price_uf: 20_900,
    total_clp_per_m2: 4_561_419,
    price_uf_per_m2: 110.004,
  };
  const rent = listing('R', -33.4, -70.6, figures);
  const sale = listing('S', -33.4, -70.6, { ...figures, operation: 'sale' });

  it('are in pesos for a rent and in UF for a sale', () => {
    expect([amountOf(rent), perM2Of(rent)]).toEqual([866_669_705, 4_561_419]);
    expect([amountOf(sale), perM2Of(sale)]).toEqual([20_900, 110.004]);
  });

  it('are written in that unit', () => {
    expect(formatAmount(1_866_000, 'rent')).toBe('$1.866.000');
    expect(formatAmount(11_164.6, 'sale')).toBe('UF 11.165');
    expect(formatPerM2(26_657.4, 'rent')).toBe('$26.657');
    // Always one decimal, so the figures of a column line up.
    expect(formatPerM2(62, 'sale')).toBe('UF 62,0');
    expect(perM2Text(rent)).toBe('$4.561.419/m²');
    expect(perM2Text(sale)).toBe('UF 110,0/m²');
    expect(perM2Text({ ...sale, price_uf_per_m2: null })).toBeNull();
  });
});

describe('displayPrice', () => {
  it('shows the rent plus the building fees, and keeps both parts', () => {
    expect(
      displayPrice({
        ...READ,
        price: 1_700_000,
        currency: 'CLP',
        price_clp: 1_700_000,
        common_expenses_clp: 166_000,
        total_clp: 1_866_000,
      }),
    ).toEqual({
      ...PLAIN,
      main: '$1.866.000',
      published: null,
      rent: '$1.700.000',
      fee: '$166.000',
    });
  });

  it('shows the rent alone for a listing that states no building fees', () => {
    expect(
      displayPrice({
        ...READ,
        price: 1_866_000,
        currency: 'CLP',
        price_clp: 1_866_000,
        common_expenses_clp: null,
        total_clp: 1_866_000,
      }),
    ).toEqual({ ...PLAIN, main: '$1.866.000', published: null, rent: '$1.866.000', fee: null });
  });

  it('shows a UF rent in pesos with the fee on top, and keeps the published rent', () => {
    expect(
      displayPrice({
        ...READ,
        price: 45,
        currency: 'CLF',
        price_clp: 1_866_035,
        common_expenses_clp: 166_000,
        total_clp: 2_032_035,
      }),
    ).toEqual({
      ...PLAIN,
      main: '$2.032.035',
      published: 'UF 45,00',
      rent: '$1.866.035',
      fee: '$166.000',
    });
  });

  it('keeps the published UF rent of a listing without building fees', () => {
    expect(
      displayPrice({
        ...READ,
        price: 26,
        currency: 'CLF',
        price_clp: 1_078_154,
        common_expenses_clp: null,
        total_clp: 1_078_154,
      }),
    ).toEqual({
      ...PLAIN,
      main: '$1.078.154',
      published: 'UF 26,00',
      rent: '$1.078.154',
      fee: null,
    });
  });

  it('shows a dollar rent in pesos and keeps the published rent', () => {
    expect(
      displayPrice({
        ...READ,
        price: 1650,
        currency: 'USD',
        price_clp: 1_693_065,
        common_expenses_clp: 250_000,
        total_clp: 1_943_065,
      }),
    ).toEqual({
      ...PLAIN,
      main: '$1.943.065',
      published: 'US$1.650',
      rent: '$1.693.065',
      fee: '$250.000',
    });
  });

  it('falls back to the published rent when there is no rate', () => {
    // Without a rate the view has no rent in pesos, so no fee it can believe and no total.
    expect(
      displayPrice({
        ...READ,
        price: 26,
        currency: 'CLF',
        price_clp: null,
        common_expenses_clp: null,
        total_clp: null,
      }),
    ).toEqual({ ...PLAIN, main: 'UF 26,00', published: null, rent: null, fee: null });
  });

  it('has nothing to show for a listing without a price', () => {
    expect(
      displayPrice({
        ...READ,
        price: null,
        currency: null,
        price_clp: null,
        common_expenses_clp: null,
        total_clp: null,
      }),
    ).toEqual({ ...PLAIN, main: null, published: null, rent: null, fee: null });
  });

  it('tells a fee that is not known yet from one the page does not state', () => {
    const uf = {
      operation: 'rent' as const,
      price: 26,
      currency: 'CLF' as const,
      price_clp: 1_078_154,
      price_uf: 26,
      common_expenses_clp: null,
      total_clp: 1_078_154,
      is_project: false,
    };
    expect(displayPrice({ ...uf, page_read_at: null })).toMatchObject({
      main: '$1.078.154',
      fee: null,
      feeUnread: true,
    });
    expect(displayPrice({ ...uf, ...READ })).toMatchObject({ fee: null, feeUnread: false });
    // A fee that is there was read, whatever became of the page since.
    expect(displayPrice({ ...uf, common_expenses_clp: 90_000, page_read_at: null })).toMatchObject({
      fee: '$90.000',
      feeUnread: false,
    });
  });

  it('shows a sale in UF with its pesos, and nothing about a rent or a fee', () => {
    const sale = { ...READ, operation: 'sale' as const, common_expenses_clp: null };
    const alone = { ...PLAIN, rent: null, fee: null };
    const uf = {
      price: 20_900,
      currency: 'CLF' as const,
      price_uf: 20_900,
      price_clp: 866_669_705,
      total_clp: 866_669_705,
    };
    expect(displayPrice({ ...sale, ...uf })).toEqual({
      ...alone,
      main: 'UF 20.900',
      published: null,
      inPesos: '$866.669.705',
    });
    // One published with decimals keeps them.
    expect(displayPrice({ ...sale, ...uf, price: 5_999.9, price_uf: 5_999.9 }).main).toBe(
      'UF 5.999,90',
    );
    // Without a rate it still has its price.
    expect(displayPrice({ ...sale, ...uf, price_clp: null, total_clp: null })).toEqual({
      ...alone,
      main: 'UF 20.900',
      published: null,
    });
    // Nor is a fee waited for while its page was not read.
    expect(displayPrice({ ...sale, ...uf, page_read_at: null }).feeUnread).toBe(false);
  });

  it('shows a sale published in pesos in whole UF, next to the published price', () => {
    const sale = { ...READ, operation: 'sale' as const, common_expenses_clp: null };
    const pesos = { price: 868_000_000, currency: 'CLP' as const, total_clp: 868_000_000 };
    expect(
      displayPrice({ ...sale, ...pesos, price_clp: 868_000_000, price_uf: 20_932.08 }),
    ).toEqual({
      ...PLAIN,
      rent: null,
      fee: null,
      main: 'UF 20.932',
      published: '$868.000.000',
    });
    // Without a rate there is no UF: the published price is the price.
    expect(displayPrice({ ...sale, ...pesos, price_clp: 868_000_000 })).toMatchObject({
      main: '$868.000.000',
      published: null,
      inPesos: null,
    });
  });

  it('says that the price of a project is the lowest of its homes', () => {
    const project = { ...READ, is_project: true };
    const pesos = {
      price: 946_836,
      currency: 'CLP' as const,
      price_clp: 946_836,
      common_expenses_clp: null,
      total_clp: 946_836,
    };
    expect(displayPrice({ ...pesos, ...project })).toMatchObject({
      main: '$946.836',
      lowest: true,
    });
    const noRate = { ...pesos, price_clp: null, total_clp: null };
    expect(displayPrice({ ...noRate, ...project })).toMatchObject({
      main: '$946.836',
      lowest: true,
    });
    // Without a price there is none to be the lowest.
    const noPrice = { ...noRate, price: null, currency: null };
    expect(displayPrice({ ...noPrice, ...project })).toMatchObject({ main: null, lowest: false });
  });
});

describe('the money of the price filter', () => {
  it('is the mode’s own, or the other one at the UF of today', () => {
    expect(moneyFactor('rent', 'clp', null)).toBe(1);
    expect(moneyFactor('sale', 'uf', null)).toBe(1);
    expect(moneyFactor('rent', 'uf', 40_000)).toBe(1 / 40_000);
    expect(moneyFactor('sale', 'clp', 40_000)).toBe(40_000);
    expect(moneyFactor('sale', 'clp', null)).toBeNull();
    expect(moneyFactor('rent', 'uf', 0)).toBeNull();
  });

  it('writes a bound in it', () => {
    expect(formatMoney(1_200_000, 'clp')).toBe('$1.200.000');
    expect(formatMoney(29, 'uf')).toBe('UF 29');
  });
});
