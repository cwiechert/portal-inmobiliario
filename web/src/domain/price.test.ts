import { describe, expect, it } from 'vitest';
import { displayPrice } from './price';

/** An ordinary rent: one home, whose page was read. */
const READ = {
  operation: 'rent' as const,
  page_read_at: '2026-12-04T08:21:47',
  is_project: false,
};
const PLAIN = { feeUnread: false, lowest: false };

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
      original: null,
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
    ).toEqual({ ...PLAIN, main: '$1.866.000', original: null, rent: '$1.866.000', fee: null });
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
      original: 'UF 45,00',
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
      original: 'UF 26,00',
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
      original: 'US$1.650',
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
    ).toEqual({ ...PLAIN, main: 'UF 26,00', original: null, rent: null, fee: null });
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
    ).toEqual({ ...PLAIN, main: null, original: null, rent: null, fee: null });
  });

  it('tells a fee that is not known yet from one the page does not state', () => {
    const uf = {
      operation: 'rent' as const,
      price: 26,
      currency: 'CLF' as const,
      price_clp: 1_078_154,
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

  it('shows a sale as its price alone: nothing about a rent or a fee', () => {
    const sale = { ...READ, operation: 'sale' as const, common_expenses_clp: null };
    const alone = { ...PLAIN, rent: null, fee: null };
    expect(
      displayPrice({
        ...sale,
        price: 20_900,
        currency: 'CLF',
        price_clp: 866_669_705,
        total_clp: 866_669_705,
      }),
    ).toEqual({ ...alone, main: '$866.669.705', original: 'UF 20.900,00' });

    // Nor is a fee waited for while its page was not read.
    const pesos = { price: 868_000_000, price_clp: 868_000_000, total_clp: 868_000_000 };
    expect(displayPrice({ ...sale, ...pesos, currency: 'CLP', page_read_at: null })).toEqual({
      ...alone,
      main: '$868.000.000',
      original: null,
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
