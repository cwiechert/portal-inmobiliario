// The columns of the table of results, in the order they show. A column is named after the
// field it shows, and the four the results can be ordered by are the `SORT_COLUMNS` of
// domain/sort.ts: their headers order the table.
import {
  createColumnHelper,
  metaHelper,
  rowSortingFeature,
  tableFeatures,
} from '@tanstack/react-table';
import { isNew, listedLine } from '@/components/listingText';
import { PriceText } from '@/components/PriceText';
import { Badge } from '@/components/ui/badge';
import type { ListingRow } from '@/data/schema';
import { isOutlier } from '@/domain/quality';
import { en } from '@/i18n/en';
import { formatArea, formatClp, formatInteger } from '@/lib/format';

/** What the table needs to know to draw a column. */
type ColumnMeta = {
  /** A figure: it lines up at the right edge of its column, and so does its header. */
  figure?: true;
  /** The column that takes the width the others leave. Below 1280 px it is not shown. */
  rest?: true;
};

// The rows arrive in their order (`manualSorting` in ListingsTable): the sorting feature only
// tells each header whether its column is the current order.
export const features = tableFeatures({
  rowSortingFeature,
  columnMeta: metaHelper<ColumnMeta>(),
});

const helper = createColumnHelper<typeof features, ListingRow>();
const { columns: names } = en.table;
const { missing } = en.shell;

export const columns = helper.columns([
  helper.accessor('total_clp', {
    header: names.total_clp,
    // The total, then what it is made of in small type, as in a row of the list.
    cell: ({ row }) => (
      <span className="font-semibold tracking-tight">
        <PriceText listing={row.original} layout="inline" />
      </span>
    ),
  }),
  helper.accessor('total_clp_per_m2', {
    header: names.total_clp_per_m2,
    // The header says "per m²", so the figure is the pesos alone.
    cell: ({ row }) => {
      const perM2 = row.original.total_clp_per_m2;
      return perM2 === null ? missing : formatClp(perM2);
    },
    meta: { figure: true },
  }),
  helper.accessor('bedrooms', {
    header: names.bedrooms,
    cell: ({ row }) => {
      const { bedrooms } = row.original;
      return bedrooms === null ? missing : formatInteger(bedrooms);
    },
    enableSorting: false,
    meta: { figure: true },
  }),
  helper.accessor('bathrooms', {
    header: names.bathrooms,
    cell: ({ row }) => {
      const { bathrooms } = row.original;
      return bathrooms === null ? missing : formatInteger(bathrooms);
    },
    enableSorting: false,
    meta: { figure: true },
  }),
  helper.accessor('area_m2', {
    header: names.area_m2,
    cell: ({ row }) => {
      const area = row.original.area_m2;
      return area === null ? missing : formatArea(area);
    },
    meta: { figure: true },
  }),
  helper.accessor('furnished', {
    header: names.furnished,
    cell: ({ row }) => {
      const { furnished } = row.original;
      if (furnished === null) {
        return missing;
      }
      return furnished ? en.table.yes : en.table.no;
    },
    enableSorting: false,
  }),
  helper.accessor('listed_date', {
    header: names.listed_date,
    // How long ago, as the list says it; the order is by the date itself.
    cell: ({ row }) => listedLine(row.original),
  }),
  helper.accessor('title', {
    header: names.title,
    cell: ({ row }) => <TitleCell listing={row.original} />,
    enableSorting: false,
    meta: { rest: true },
  }),
]);

/**
 * The portal's title, cut where the column ends, and after it the tags the other columns do
 * not already say: New and Outlier (Furnished has a column of its own).
 */
function TitleCell({ listing }: { listing: ListingRow }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="truncate text-foreground-soft">{listing.title ?? listing.id}</span>
      {isNew(listing) && <Badge variant="fresh">{en.listing.isNew}</Badge>}
      {isOutlier(listing) && <Badge variant="outline">{en.quality.badge}</Badge>}
    </span>
  );
}
