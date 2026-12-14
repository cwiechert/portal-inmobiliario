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
  /** True while the page that would state the fees was not read: `fee` is then not known yet. */
  feeUnread: boolean;
  /** True for a project with a price: `main` is the one of the cheapest of its homes. */
  lowest: boolean;
};

/**
 * The price of a listing is what a month costs: the rent plus the building fees ("gastos
 * comunes"). That is `total_clp` in all_listings_v, which is the rent alone when the listing
 * states no fee. Every price is shown in pesos. The database converts UF and dollar rents with
 * the day's rates, so that value moves a little every day; the published rent is kept next to
 * it. Without a rate, the published rent is all there is.
 * The fees are read on the listing's own page, some time after the listing is found: until
 * then there are none, which is not the same as a page that states none.
 */
export function displayPrice(
  listing: Pick<
    ListingRow,
    | 'price'
    | 'currency'
    | 'price_clp'
    | 'common_expenses_clp'
    | 'total_clp'
    | 'page_read_at'
    | 'is_project'
  >,
): DisplayPrice {
  const { price, currency, price_clp, common_expenses_clp, total_clp } = listing;
  const published = price !== null && currency !== null ? formatPrice(price, currency) : null;
  const rent = price_clp === null ? null : formatClp(price_clp);
  const fee = common_expenses_clp === null ? null : formatClp(common_expenses_clp);
  const feeUnread = common_expenses_clp === null && listing.page_read_at === null;
  const main = total_clp === null ? published : formatClp(total_clp);
  return {
    main,
    original: total_clp === null || currency === 'CLP' ? null : published,
    rent,
    fee,
    feeUnread,
    lowest: listing.is_project && main !== null,
  };
}
