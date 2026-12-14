import { type DisplayPrice, displayPrice } from '@/domain/price';
import { en } from '@/i18n/en';

type Props = {
  listing: Parameters<typeof displayPrice>[0];
  /** `stacked` puts what the price is made of on its own line; `inline` keeps it on the same one. */
  layout: 'stacked' | 'inline';
};

/**
 * What the price is made of. With building fees, the rent (as published when that is in UF or
 * dollars) plus the fee: `UF 45,00 + $166.000`. Without, the published UF or dollar rent if
 * there is one, and `rent only`, or `fees unread` while the page that would state them was not
 * read. For a sale, the price as published when that is in UF or dollars: `UF 20.900,00`.
 * Nothing without a rate: the price is the published one itself.
 */
function madeOf({ original, rent, fee, feeUnread }: DisplayPrice): string | null {
  if (rent === null) {
    return original;
  }
  if (fee !== null) {
    return en.listing.rentPlusFeeShort(original ?? rent, fee);
  }
  const alone = feeUnread ? en.listing.feesUnread : en.listing.rentOnly;
  return original === null ? alone : `${original} · ${alone}`;
}

/**
 * A listing's price in pesos (a rent with its building fees, or what a sale asks), with what it
 * is made of next to it in small type. A project's price is the lowest of its homes:
 * `from $1.676.000`.
 */
export function PriceText({ listing, layout }: Props) {
  const price = displayPrice(listing);
  if (price.main === null) {
    return <>{en.shell.missing}</>;
  }
  const parts = madeOf(price);
  return (
    <span className="tabular-nums">
      {price.lowest && (
        <span className="text-xs font-normal tracking-normal text-muted-foreground">
          {`${en.listing.from} `}
        </span>
      )}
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
