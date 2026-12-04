import type { ListingRow } from '@/data/schema';
import { displayPrice } from '@/domain/price';
import { en } from '@/i18n/en';

type Props = {
  listing: Pick<ListingRow, 'price' | 'currency' | 'price_clp'>;
  /** `stacked` puts the published price on its own line; `inline` keeps it on the same one. */
  layout: 'stacked' | 'inline';
};

/** A listing's price in pesos, with the published UF or dollar price next to it in small type. */
export function PriceText({ listing, layout }: Props) {
  const { main, original } = displayPrice(listing);
  if (main === null) {
    return <>{en.shell.missing}</>;
  }
  return (
    <span className="tabular-nums">
      {main}
      {original !== null && (
        <span
          className={
            layout === 'stacked'
              ? 'block text-xs font-normal tracking-normal text-muted-foreground'
              : 'text-xs font-normal tracking-normal text-muted-foreground'
          }
        >
          {layout === 'inline' && ' '}
          {original}
        </span>
      )}
    </span>
  );
}
