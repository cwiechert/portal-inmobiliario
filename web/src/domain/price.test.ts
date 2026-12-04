import { describe, expect, it } from 'vitest';
import { displayPrice } from './price';

describe('displayPrice', () => {
  it('shows a peso price as it is', () => {
    expect(displayPrice({ price: 1_866_000, currency: 'CLP', price_clp: 1_866_000 })).toEqual({
      main: '$1.866.000',
      original: null,
    });
  });

  it('shows a UF price in pesos and keeps the published price', () => {
    expect(displayPrice({ price: 26, currency: 'CLF', price_clp: 1_078_154 })).toEqual({
      main: '$1.078.154',
      original: 'UF 26,00',
    });
  });

  it('shows a dollar price in pesos and keeps the published price', () => {
    expect(displayPrice({ price: 1650, currency: 'USD', price_clp: 1_693_065 })).toEqual({
      main: '$1.693.065',
      original: 'US$1.650',
    });
  });

  it('falls back to the published price when there is no rate', () => {
    expect(displayPrice({ price: 26, currency: 'CLF', price_clp: null })).toEqual({
      main: 'UF 26,00',
      original: null,
    });
  });

  it('has nothing to show for a listing without a price', () => {
    expect(displayPrice({ price: null, currency: null, price_clp: null })).toEqual({
      main: null,
      original: null,
    });
  });
});
