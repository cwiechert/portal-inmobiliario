import type { ListingRow } from '@/data/schema';
import { formatClp, formatPrice } from '@/lib/format';

export type DisplayPrice = {
  /** The price to show first: in pesos whenever the listing can be converted. */
  main: string | null;
  /** The price as published, when it is in UF or dollars and `main` is its value in pesos. */
  original: string | null;
};

/**
 * Every price is shown in pesos. The database converts UF and dollar prices with the day's
 * rates (`price_clp` in listings_v), so that value moves a little every day; the published
 * price is kept next to it. Without a rate, the published price is all there is.
 */
export function displayPrice(
  listing: Pick<ListingRow, 'price' | 'currency' | 'price_clp'>,
): DisplayPrice {
  const { price, currency, price_clp: clp } = listing;
  const published = price !== null && currency !== null ? formatPrice(price, currency) : null;
  if (clp === null) {
    return { main: published, original: null };
  }
  return { main: formatClp(clp), original: currency === 'CLP' ? null : published };
}
