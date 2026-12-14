import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { en } from '@/i18n/en';
import { PriceText } from './PriceText';

type Listing = Parameters<typeof PriceText>[0]['listing'];

// The words a row, a popup and the phone's card write next to a price. Which ones is decided
// inside the component, so it is rendered and its tags are taken away.
function text(listing: Listing, layout: 'inline' | 'stacked' = 'inline'): string {
  return renderToStaticMarkup(createElement(PriceText, { listing, layout })).replace(
    /<[^>]+>/g,
    '',
  );
}

const pesos: Listing = {
  operation: 'rent',
  is_project: false,
  page_read_at: '2026-12-04T08:21:47',
  price: 1_700_000,
  currency: 'CLP',
  price_clp: 1_700_000,
  common_expenses_clp: 166_000,
  total_clp: 1_866_000,
};
const uf: Listing = {
  operation: 'rent',
  is_project: false,
  page_read_at: '2026-12-04T08:21:47',
  price: 45,
  currency: 'CLF',
  price_clp: 1_866_000,
  common_expenses_clp: 166_000,
  total_clp: 2_032_000,
};

describe('PriceText', () => {
  it('writes the rent and the fee after a price that includes building fees', () => {
    expect(text(pesos)).toBe('$1.866.000 $1.700.000 + $166.000');
    expect(text(uf)).toBe('$2.032.000 UF 45,00 + $166.000');
  });

  it('says "rent only" after a price without building fees', () => {
    expect(text({ ...pesos, common_expenses_clp: null, total_clp: 1_700_000 })).toBe(
      '$1.700.000 rent only',
    );
    expect(text({ ...uf, common_expenses_clp: null, total_clp: 1_866_000 })).toBe(
      '$1.866.000 UF 45,00 · rent only',
    );
  });

  it('says "fees unread" instead while the page that would state them was not read', () => {
    const unread = { common_expenses_clp: null, page_read_at: null };
    expect(text({ ...pesos, ...unread, total_clp: 1_700_000 })).toBe('$1.700.000 fees unread');
    expect(text({ ...uf, ...unread, total_clp: 1_866_000 })).toBe(
      '$1.866.000 UF 45,00 · fees unread',
    );
    expect(text({ ...uf, price_clp: null, total_clp: null, ...unread })).toBe('UF 45,00');
  });

  it('writes "from" before the price of a project', () => {
    expect(text({ ...pesos, is_project: true })).toBe('from $1.866.000 $1.700.000 + $166.000');
    expect(text({ ...uf, is_project: true }, 'stacked')).toBe('from $2.032.000UF 45,00 + $166.000');
  });

  it('writes the published price after that of a sale, and nothing after one in pesos', () => {
    const sale = { operation: 'sale', common_expenses_clp: null, page_read_at: null } as const;
    const house = { ...uf, ...sale, price: 20_900, price_clp: 866_669_705, total_clp: 866_669_705 };
    expect(text(house)).toBe('$866.669.705 UF 20.900,00');
    expect(text({ ...house, is_project: true }, 'stacked')).toBe('from $866.669.705UF 20.900,00');
    expect(text({ ...pesos, ...sale })).toBe('$1.866.000');
    // Without a rate the published price is the price itself.
    expect(text({ ...house, price_clp: null, total_clp: null })).toBe('UF 20.900,00');
  });

  it('writes nothing after a rent that could not be turned into pesos', () => {
    // Without a rate the published rent is the price itself: "rent only" would be a guess.
    const noRate = { ...uf, price_clp: null, common_expenses_clp: null, total_clp: null };
    expect(text(noRate)).toBe('UF 45,00');
    expect(text(noRate, 'stacked')).toBe('UF 45,00');
  });

  it('puts the same words on a line of their own when stacked', () => {
    const markup = renderToStaticMarkup(
      createElement(PriceText, { listing: uf, layout: 'stacked' }),
    );
    expect(markup).toContain('block');
    // No space between the two: they are two lines.
    expect(text(uf, 'stacked')).toBe('$2.032.000UF 45,00 + $166.000');
  });

  it('shows a dash for a listing without a price', () => {
    const none = {
      ...uf,
      is_project: true,
      price: null,
      price_clp: null,
      common_expenses_clp: null,
      total_clp: null,
    };
    expect(text(none)).toBe(en.shell.missing);
  });
});
