// What a listing costs, and how it is written. A rent is in pesos, as its fees and whoever pays
// them are; a sale is in UF, the unit homes are sold in here: it is what the portal publishes
// for nearly all of them, and unlike their pesos it does not move with the rate of each day.
import type { Currency, ListingRow, Operation } from '@/data/schema';
import { formatClp, formatPrice, formatUf } from '@/lib/format';

/**
 * The price of a listing in the unit of its mode: what a month of a rent costs, in pesos (the
 * rent plus the building fees), or what a sale asks, in UF. Null when it is not known.
 */
export function amountOf(
  row: Pick<ListingRow, 'operation' | 'total_clp' | 'price_uf'>,
): number | null {
  return row.operation === 'rent' ? row.total_clp : row.price_uf;
}

/** That price per m², in the same unit. */
export function perM2Of(
  row: Pick<ListingRow, 'operation' | 'total_clp_per_m2' | 'price_uf_per_m2'>,
): number | null {
  return row.operation === 'rent' ? row.total_clp_per_m2 : row.price_uf_per_m2;
}

/** The money of a price: pesos or UF. */
export type Money = 'clp' | 'uf';
export const MONEYS = ['clp', 'uf'] as const satisfies readonly Money[];

/** The money of a mode: what its prices are shown, ordered and filtered in. */
export const OWN_MONEY: Record<Operation, Money> = { rent: 'clp', sale: 'uf' };

/**
 * What one of a mode's own money is in `money`, at the UF of today: 1 in its own money, a
 * peso of a rent in UF, or a UF of a sale in pesos. The price filter may be set in either
 * (`Filters.cur`). Null without the UF.
 */
export function moneyFactor(
  operation: Operation,
  money: Money,
  ufClp: number | null,
): number | null {
  if (money === OWN_MONEY[operation]) {
    return 1;
  }
  if (ufClp === null || !(ufClp > 0)) {
    return null;
  }
  return money === 'uf' ? 1 / ufClp : ufClp;
}

/** A price in a money, or a bound of the price filter: `$1.866.000`, `UF 11.165`. */
export function formatMoney(value: number, money: Money): string {
  return money === 'clp' ? formatClp(value) : formatUf(value, 0);
}

/** A price of a mode, or a bound of its filter: `$1.866.000`, `UF 11.165`. */
export function formatAmount(value: number, operation: Operation): string {
  return formatMoney(value, OWN_MONEY[operation]);
}

/** A price per m² where its name says so (a column of the table): `$26.657`, `UF 62,5`. */
export function formatPerM2(value: number, operation: Operation): string {
  return operation === 'rent' ? formatClp(value) : formatUf(value, 1);
}

/** The price per m² of a listing where nothing else says it: `$26.657/m²`, `UF 62,5/m²`. */
export function perM2Text(row: Parameters<typeof perM2Of>[0]): string | null {
  const value = perM2Of(row);
  return value === null ? null : `${formatPerM2(value, row.operation)}/m²`;
}

/**
 * A price as it was published. One of a sale in UF has only the decimals it was published with:
 * `UF 11.165`, `UF 4.750,50`.
 */
export function formatPublished(price: number, currency: Currency, operation: Operation): string {
  return operation === 'sale' && currency === 'CLF' && Number.isInteger(price)
    ? formatUf(price, 0)
    : formatPrice(price, currency);
}

export type DisplayPrice = {
  /**
   * The price to show first: for a rent the rent plus the building fees, in pesos whenever it
   * can be; for a sale what it asks, in UF whenever it can be.
   */
  main: string | null;
  /** The price as published, when that is in another money than `main`. */
  published: string | null;
  /** What a sale published in UF is in pesos, at the rate of the day. */
  inPesos: string | null;
  /** The rent alone, in pesos; null without a rate, and for a sale. */
  rent: string | null;
  /** The building fees of a month; null when the listing states none that can be believed. */
  fee: string | null;
  /** True while the page that would state the fees was not read: `fee` is then not known yet. */
  feeUnread: boolean;
  /** True for a project with a price: `main` is the one of the cheapest of its homes. */
  lowest: boolean;
};

/**
 * The price of a rent is what a month costs: the rent plus the building fees ("gastos
 * comunes"). That is `total_clp` in all_listings_v, which is the rent alone when the listing
 * states no fee. The database converts UF and dollar prices with the day's rates, so that value
 * moves a little every day; the published price is kept next to it.
 * The fees are read on the listing's own page, some time after the listing is found: until
 * then there are none, which is not the same as a page that states none.
 * A sale is its price and nothing else: no fee joins it, whatever its page states (the view
 * leaves it out of `total_clp`). One published in UF keeps the decimals it was published with;
 * one in pesos or dollars is shown in whole UF, with the published price next to it.
 * Without a rate, the published price is all there is.
 */
export function displayPrice(
  listing: Pick<
    ListingRow,
    | 'operation'
    | 'price'
    | 'currency'
    | 'price_clp'
    | 'price_uf'
    | 'common_expenses_clp'
    | 'total_clp'
    | 'page_read_at'
    | 'is_project'
  >,
): DisplayPrice {
  const { price, currency, price_clp, common_expenses_clp, operation } = listing;
  const isRent = operation === 'rent';
  const asPublished =
    price !== null && currency !== null ? formatPublished(price, currency, operation) : null;
  const amount = amountOf(listing);
  const inOwnMoney = currency === (isRent ? 'CLP' : 'CLF');
  const main =
    amount === null || (!isRent && inOwnMoney) ? asPublished : formatAmount(amount, operation);
  return {
    main,
    published: amount === null || inOwnMoney ? null : asPublished,
    inPesos: !isRent && inOwnMoney && price_clp !== null ? formatClp(price_clp) : null,
    rent: isRent && price_clp !== null ? formatClp(price_clp) : null,
    fee: isRent && common_expenses_clp !== null ? formatClp(common_expenses_clp) : null,
    feeUnread: isRent && common_expenses_clp === null && listing.page_read_at === null,
    lowest: listing.is_project && main !== null,
  };
}
