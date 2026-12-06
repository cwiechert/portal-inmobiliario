import type { ListingRow } from '@/data/schema';
import { type DisplayPrice, displayPrice } from '@/domain/price';
import { en } from '@/i18n/en';

type Props = {
  listing: Pick<
    ListingRow,
    'price' | 'currency' | 'price_clp' | 'common_expenses_clp' | 'total_clp'
  >;
  /** `stacked` puts what the price is made of on its own line; `inline` keeps it on the same one. */
  layout: 'stacked' | 'inline';
};

/**
 * What the price is made of. With building fees, the rent (as published when that is in UF or
 * dollars) plus the fee: `UF 45,00 + $166.000`. Without, the published UF or dollar rent if
 * there is one, and `rent only`. Nothing without a rate: the price is the published rent itself.
 */
function madeOf({ original, rent, fee }: DisplayPrice): string | null {
  if (rent === null) {
    return null;
  }
  if (fee !== null) {
    return en.listing.rentPlusFeeShort(original ?? rent, fee);
  }
  return original === null ? en.listing.rentOnly : `${original} · ${en.listing.rentOnly}`;
}

/**
 * A listing's price, the rent plus the building fees in pesos, with what it is made of next to
 * it in small type.
 */
export function PriceText({ listing, layout }: Props) {
  const price = displayPrice(listing);
  if (price.main === null) {
    return <>{en.shell.missing}</>;
  }
  const parts = madeOf(price);
  return (
    <span className="tabular-nums">
      {price.main}
      {/* The space is outside the small text, which does not break: on a line too short for
          both, it goes to the next one whole. */}
      {parts !== null && layout === 'inline' && ' '}
      {parts !== null && (
        <span
          className={
            layout === 'stacked'
              ? 'block text-xs font-normal tracking-normal text-muted-foreground'
              : 'text-xs font-normal tracking-normal whitespace-nowrap text-muted-foreground'
          }
        >
          {parts}
        </span>
      )}
    </span>
  );
}
