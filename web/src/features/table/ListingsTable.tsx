import { FlexRender, type Header, type Row, useTable } from '@tanstack/react-table';
import { cn } from 'cn';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { handleRowKeyDown, rowSelector } from '@/app/listKeyboard';
import { clearRowHoverOf, useRowHover } from '@/app/useRowHover';
import { HeatLegend } from '@/components/HeatLegend';
import type { ListingRow } from '@/data/schema';
import { locationKey } from '@/domain/locations';
import { SORT_COLUMNS, type SortColumn, sortAfterClick, sortParts } from '@/domain/sort';
import { Pager } from '@/features/list/Pager';
import {
  DiscardedNote,
  DroppedNote,
  NoResults,
  NotLoaded,
  OutliersNote,
  RowRange,
  useStartAtTop,
  type Waiting,
} from '@/features/list/resultsParts';
import { en } from '@/i18n/en';
import { useHasActiveRow, useIsHovered, useUiStore } from '@/state/uiStore';
import { listPage, pageOfIndex, useUrlState } from '@/state/urlState';
import { columns, features, MarksCell, saleColumns } from './columns';

type Props = {
  /** The listings the filters keep, in the order to show them. */
  rows: readonly ListingRow[];
  /** How many listings the view of the marks is about, whatever the other filters. */
  total: number;
  /** How many outliers the other filters keep: hidden by default, or shown. */
  outliers: number;
  /** How many discarded listings the everyday view hides. */
  discarded: number;
  /** Rows the server sent that could not be read. */
  dropped: number;
  /** Set while the listings of the mode are not there: `rows` is empty then. */
  waiting: Waiting | null;
  /** The open listing; null also while the listings are not there. */
  id: string | null;
  /** True where nothing else on screen says what the dots of the price per m² are. */
  legend: boolean;
};

/**
 * The results as a table, in the table view of a computer (`?v=table` from 768 px): the same
 * listings, the same order and the same page as the list, one line each. The headers of the
 * columns the results can be ordered by are buttons. A row opens its listing next to the table,
 * under the small map.
 */
export function ListingsTable(props: Props) {
  const { rows: allRows, total, outliers, discarded, dropped, waiting, id, legend } = props;
  const { op, p, sort, select, setPage, setSort, followToPage } = useUrlState();
  // The table library asks for the same array while its rows are the same.
  const { page, pages, start, rows } = useMemo(() => listPage(allRows, p), [allRows, p]);
  // Without a row the keyboard has been on, the first one is in the Tab order.
  const activeOnPage = useHasActiveRow(rows);

  const scroller = useRef<HTMLDivElement>(null);
  const focusFirstRowNext = useStartAtTop(allRows.length, page, false, scroller);

  // A listing opened somewhere else (a marker of the small map, Previous and Next of the panel,
  // an address) may be on another page: the table goes there. Only when a listing opens, so the
  // pages can still be turned while it is open.
  const followed = useRef<string | null>(null);
  /** The listing that has just opened, until its row has been brought into view. */
  const toShow = useRef<string | null>(null);
  useEffect(() => {
    if (followed.current === id) {
      return;
    }
    followed.current = id;
    const index = id === null ? -1 : allRows.findIndex((row) => row.id === id);
    // One that the filters leave out has no row to show, now or when they change.
    toShow.current = index === -1 ? null : id;
    if (index !== -1 && pageOfIndex(index) !== page) {
      followToPage(pageOfIndex(index));
    }
  });

  // Its row comes into view, and the focus stays where it is (in the panel, or on the map).
  // Once, when the listing opens: a row that comes onto the page later (another one was
  // discarded, the pages were turned) leaves the table where the user has it.
  const openOnPage = id !== null && rows.some((row) => row.id === id);
  useEffect(() => {
    if (id !== null && openOnPage && toShow.current === id) {
      toShow.current = null;
      scroller.current
        ?.querySelector<HTMLElement>(rowSelector(id))
        ?.scrollIntoView({ block: 'nearest' });
    }
  }, [id, openOnPage]);

  // The order lives in the URL; the table only needs to know which header to mark.
  const sorting = useMemo(() => {
    const { column, direction } = sortParts(sort);
    return [{ id: column, desc: direction === 'desc' }];
  }, [sort]);
  const table = useTable({
    features,
    columns: op === 'sale' ? saleColumns : columns,
    data: rows,
    getRowId: (row) => row.id,
    manualSorting: true,
    state: { sorting },
  });

  return (
    <section
      aria-label={en.table.label}
      // Where SidePanel looks for the row to give the focus back to.
      data-table
      // `@container`: the column of the title shows by the width the table has, which is not
      // the window's alone (the column of the filters may be next to it).
      className="@container flex min-h-0 min-w-0 flex-col bg-background md:col-start-1 md:row-span-2 md:row-start-1"
    >
      {/* Its one line is as high without the pager, which an empty table has no use for. The
          count is in the bar at the top. */}
      <div className="flex min-h-[45px] shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-2">
        <RowRange start={start} count={rows.length} />
        <OutliersNote outliers={outliers} />
        <DiscardedNote discarded={discarded} />
        <DroppedNote dropped={dropped} />
        {allRows.length > 0 && (
          <div className="ml-auto flex items-center gap-4">
            {/* Only where it fits on the line. */}
            {legend && <HeatLegend className="@max-[859px]:hidden" />}
            <Pager page={page} pages={pages} onPage={setPage} />
          </div>
        )}
      </div>
      {waiting !== null ? (
        <NotLoaded waiting={waiting} />
      ) : (
        allRows.length === 0 && <NoResults total={total} onClear={focusFirstRowNext} />
      )}
      {/* The box that scrolls the rows, sideways too when the columns do not fit. The header
          row stays at its top, so a row brought into view stops below it (`scroll-pt-9`). A row
          that leaves a page with another one after it is replaced from that one
          (`data-refilled`). */}
      <div
        ref={scroller}
        data-rows
        data-refilled={page < pages ? '' : undefined}
        hidden={allRows.length === 0}
        className="relative min-h-0 flex-1 scroll-pt-9 overflow-auto overscroll-contain"
      >
        <table
          aria-label={en.panel.results}
          className="w-full border-separate border-spacing-0 text-sm tabular-nums"
        >
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => (
                  <HeaderCell
                    key={header.id}
                    header={header}
                    onSort={(column) => setSort(sortAfterClick(sort, column))}
                  />
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row, index) => (
              <TableRow
                key={row.id}
                row={row}
                selected={row.id === id}
                firstTabStop={index === 0 && !activeOnPage}
                onOpen={(listingId) => select({ id: listingId, loc: null })}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/**
 * A header. For a column the results can be ordered by it is a button, and the header of the
 * current order says which way it runs (`aria-sort`, and an arrow).
 */
function HeaderCell(props: {
  header: Header<typeof features, ListingRow, unknown>;
  onSort: (column: SortColumn) => void;
}) {
  const { header, onSort } = props;
  const meta = header.column.columnDef.meta;
  const sortColumn = SORT_COLUMNS.find((column) => column === header.column.id);
  const sorted = header.column.getIsSorted();
  let ariaSort: 'ascending' | 'descending' | undefined;
  if (sorted !== false) {
    ariaSort = sorted === 'asc' ? 'ascending' : 'descending';
  }
  return (
    <th
      scope="col"
      aria-sort={ariaSort}
      className={cn(
        'sticky top-0 z-10 h-9 border-b bg-background px-3 text-xs @max-[859px]:px-2.5 font-medium whitespace-nowrap text-muted-foreground',
        meta?.figure ? 'text-right' : 'text-left',
        meta?.rest && 'w-full @max-[859px]:hidden',
        meta?.controls && 'pr-0 @max-[859px]:pr-0',
      )}
    >
      {meta?.controls ? (
        <span className="sr-only">
          <FlexRender header={header} />
        </span>
      ) : sortColumn && header.column.getCanSort() ? (
        <button
          type="button"
          onClick={() => onSort(sortColumn)}
          className={cn(
            'inline-flex items-center gap-1 rounded-sm hover:text-foreground',
            sorted !== false && 'text-foreground',
            // The arrow goes before the name of a figure, so the name stays over the figures.
            meta?.figure && 'flex-row-reverse',
          )}
        >
          <FlexRender header={header} />
          {sorted === 'asc' && <ArrowUp aria-hidden="true" className="size-3" />}
          {sorted === 'desc' && <ArrowDown aria-hidden="true" className="size-3" />}
          {/* The room of the arrow, so a header does not move when it gets one. */}
          {sorted === false && <span aria-hidden="true" className="size-3" />}
        </button>
      ) : (
        <FlexRender header={header} />
      )}
    </th>
  );
}

/**
 * One listing: 36 px, one line. The whole row opens it, with a click or with Enter or Space;
 * the arrow keys go from row to row as in the list. The row of the open listing has an edge of
 * ink; the one under the pointer, the hover wash.
 */
function TableRow(props: {
  row: Row<typeof features, ListingRow>;
  selected: boolean;
  /** The row that is in the Tab order when the keyboard has not been on any row of the page. */
  firstTabStop: boolean;
  onOpen: (id: string) => void;
}) {
  const { row, selected, firstTabStop, onOpen } = props;
  const listing = row.original;
  const locKey = locationKey(listing.lat, listing.lon);
  const hovered = useIsHovered(listing.id, locKey);
  const active = useUiStore((state) => state.activeRowId === listing.id);
  const { onFocus, ...hoverHandlers } = useRowHover(listing.id, locKey);

  // A row taken away while the pointer is on it gets no "leave" event.
  useEffect(() => () => clearRowHoverOf(listing.id), [listing.id]);

  return (
    <tr
      data-row={listing.id}
      data-hovered={hovered || undefined}
      aria-selected={selected || undefined}
      tabIndex={active || firstTabStop ? 0 : -1}
      onClick={() => onOpen(listing.id)}
      onKeyDown={(event) => {
        // A key pressed on one of the row's buttons is that button's.
        if (event.target !== event.currentTarget) {
          return;
        }
        // A row is not a button: these two keys open it as they would press one.
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault(); // Space would scroll the table
          onOpen(listing.id);
          return;
        }
        handleRowKeyDown(event);
      }}
      onFocus={(event) => {
        useUiStore.getState().setActiveRow(listing.id);
        onFocus(event);
      }}
      {...hoverHandlers}
      // The focus outline of index.css, drawn inside: the box that scrolls would cut it.
      className="group cursor-pointer focus-visible:-outline-offset-2 data-hovered:bg-accent"
    >
      {row.getAllCells().map((cell, index) => {
        const meta = cell.column.columnDef.meta;
        return (
          <td
            key={cell.id}
            className={cn(
              // A table without the column of the titles has little room to spare.
              'h-9 border-b px-3 whitespace-nowrap @max-[859px]:px-2.5',
              meta?.figure && 'text-right',
              // `max-w-0` lets the column shrink to the width that is left, and cut its text.
              meta?.rest && 'w-full max-w-0 @max-[859px]:hidden',
              meta?.controls && 'pr-0 @max-[859px]:pr-0',
              index === 0 &&
                'relative before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-foreground before:opacity-0 group-aria-selected:before:opacity-100',
            )}
          >
            {/* Its buttons share the row's place in the Tab order, which the row knows. */}
            {meta?.controls ? (
              <MarksCell listing={listing} tabStop={active || firstTabStop} />
            ) : (
              <FlexRender cell={cell} />
            )}
          </td>
        );
      })}
    </tr>
  );
}
