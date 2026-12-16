// The columns of the table of results, in the order they show. A column is named after the
// field it shows, and the four the results can be ordered by are the `SORT_COLUMNS` of
// domain/sort.ts: their headers order the table.
import {
  createColumnHelper,
  metaHelper,
  rowSortingFeature,
  tableFeatures,
} from '@tanstack/react-table';
import { HeatDot } from '@/components/HeatDot';
import { KindTags, NotSeenTag, PriceCutTag } from '@/components/KindTags';
import { listedLine, notSeenLine } from '@/components/listingText';
import { PriceText } from '@/components/PriceText';
import { Badge } from '@/components/ui/badge';
import type { ListingRow } from '@/data/schema';
import { isNew } from '@/domain/filters';
import { formatPerM2, perM2Of } from '@/domain/price';
import { isOutlier } from '@/domain/quality';
import { CompareButton } from '@/features/compare/CompareButton';
import { MarkButtons, MarkSigns } from '@/features/marks/MarkButtons';
import { en } from '@/i18n/en';
import { formatArea, formatInteger } from '@/lib/format';

/** What the table needs to know to draw a column. */
type ColumnMeta = {
  /** A figure: it lines up at the right edge of its column, and so does its header. */
  figure?: true;
  /** The column that takes the width the others leave. A table under 860 px has none. */
  rest?: true;
  /** A column of buttons: its header is its name for a screen reader, and nothing to see. */
  controls?: true;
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
  helper.display({
    id: 'marks',
    header: en.marks.column,
    // `TableRow` draws this cell itself (`MarksCell`): it knows whether its row is the one
    // in the Tab order.
    cell: () => null,
    meta: { controls: true },
  }),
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
    // The header says "per m²", so the figure is the price alone.
    cell: ({ row }) => {
      const { operation, delisted_at } = row.original;
      const perM2 = perM2Of(row.original);
      if (perM2 === null) {
        return missing;
      }
      // The dots in a column of their own, whatever the length of the figures.
      return (
        <span className="flex items-center justify-between gap-2">
          <HeatDot perM2={perM2} listed={delisted_at === null} />
          {formatPerM2(perM2, operation)}
        </span>
      );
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

/** Those of the sales: the portal does not say whether a home for sale is furnished. */
export const saleColumns = columns.filter(
  (column) => !('accessorKey' in column && column.accessorKey === 'furnished'),
);

/**
 * Favourite, Discard and Compare, and after them the sign of a note. The buttons are in the Tab
 * order on the one row that is.
 */
export function MarksCell({ listing, tabStop }: { listing: ListingRow; tabStop: boolean }) {
  return (
    <span className="flex items-center gap-1">
      <span className="flex items-center gap-0.5">
        <MarkButtons id={listing.id} look="icons" tabStop={tabStop} />
        <CompareButton listing={listing} look="icon" tabStop={tabStop} />
      </span>
      <MarkSigns id={listing.id} only="note" />
    </span>
  );
}

/**
 * The portal's title, cut where the column ends, and after it the tags the other columns do
 * not already say: House, Project, New and Outlier (Furnished has a column of its own), or that
 * the portal no longer lists it. The column is narrow in a table of 860 px, where it starts to
 * show: New, which the Listed column says too, waits for one of 940 px. What still does not fit
 * is cut: a tag never makes the table wider than its box.
 */
function TitleCell({ listing }: { listing: ListingRow }) {
  const notSeen = notSeenLine(listing, 'short');
  return (
    <span className="flex items-center gap-1.5 overflow-hidden">
      <span lang="es" className="truncate text-foreground-soft">
        {listing.title ?? listing.id}
      </span>
      {notSeen !== null && <NotSeenTag text={notSeen} />}
      <KindTags listing={listing} />
      <PriceCutTag listing={listing} />
      {isNew(listing) && (
        <Badge variant="fresh" className="@max-[939px]:hidden">
          {en.listing.isNew}
        </Badge>
      )}
      {isOutlier(listing) && <Badge variant="outline">{en.quality.badge}</Badge>}
    </span>
  );
}
