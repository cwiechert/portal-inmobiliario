import type { ListingRow } from '@/data/schema';
import { formatClp, formatPrice } from '@/lib/format';

export type DisplayPrice = {
  /** The price to show first: the rent plus the building fees, in pesos whenever it can be. */
  main: string | null;
  /** The rent as published, when it is in UF or dollars and `main` is in pesos. */
  original: string | null;
  /** The rent alone, in pesos; null without a rate. */
  rent: string | null;
  /** The building fees of a month; null when the listing states none that can be believed. */
  fee: string | null;
};

/**
 * The price of a listing is what a month costs: the rent plus the building fees ("gastos
 * comunes"). That is `total_clp` in all_listings_v, which is the rent alone when the listing
 * states no fee. Every price is shown in pesos. The database converts UF and dollar rents with
 * the day's rates, so that value moves a little every day; the published rent is kept next to
 * it. Without a rate, the published rent is all there is.
 */
export function displayPrice(
  listing: Pick<
    ListingRow,
    'price' | 'currency' | 'price_clp' | 'common_expenses_clp' | 'total_clp'
  >,
): DisplayPrice {
  const { price, currency, price_clp, common_expenses_clp, total_clp } = listing;
  const published = price !== null && currency !== null ? formatPrice(price, currency) : null;
  const rent = price_clp === null ? null : formatClp(price_clp);
  const fee = common_expenses_clp === null ? null : formatClp(common_expenses_clp);
  if (total_clp === null) {
    return { main: published, original: null, rent, fee };
  }
  return {
    main: formatClp(total_clp),
    original: currency === 'CLP' ? null : published,
    rent,
    fee,
  };
}
