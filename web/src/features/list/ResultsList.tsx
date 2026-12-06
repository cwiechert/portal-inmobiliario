import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ListingRow } from '@/data/schema';
import { activeGroups } from '@/domain/filters';
import { SORT_KEYS } from '@/domain/sort';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';
import { useIsPhone } from '@/lib/useIsPhone';
import { useHasActiveRow } from '@/state/uiStore';
import { clampPage, LIST_PAGE_SIZE, useUrlState } from '@/state/urlState';
import { ListingCard } from './ListingCard';
import { Pager } from './Pager';

type Props = {
  /** The listings the filters keep, in the order to show them. */
  rows: readonly ListingRow[];
  /** How many active listings there are, whatever the filters. */
  total: number;
  /** How many outliers the other filters keep: hidden by default, or shown. */
  outliers: number;
  /** Rows the server sent that could not be read. */
  dropped: number;
  /** True while the list is not on screen: a panel covers it, or the phone shows the map. */
  covered: boolean;
};

/**
 * The results, 100 per page; the page number lives in the URL (`?p=`), like the order. From
 * 768 px the rows scroll under the heading; on a phone the heading scrolls away with them, and
 * the pages can be turned at the end of the list too.
 */
export function ResultsList({ rows: allRows, total, outliers, dropped, covered }: Props) {
  const { p, sort, filters, select, setPage, setSort, setFilters, clearFilters } = useUrlState();
  const phone = useIsPhone();
  const pages = Math.max(1, Math.ceil(allRows.length / LIST_PAGE_SIZE));
  const page = clampPage(p, allRows.length, LIST_PAGE_SIZE);
  const start = (page - 1) * LIST_PAGE_SIZE;
  const rows = allRows.slice(start, start + LIST_PAGE_SIZE);
  // Without a row the keyboard has been on, the first one is in the Tab order.
  const activeOnPage = useHasActiveRow(rows);
  const filtered = activeGroups(filters).length > 0;

  // Another page, another order or other filters: the list starts at its top again. A covered
  // list is hidden and cannot be scrolled, so it does when it shows again.
  const box = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLUListElement>(null);
  const shown = useRef({ allRows, page });
  const atOldPlace = useRef(false);
  // "Clear filters" of the empty list goes away with it: the focus then goes to the first row.
  const focusFirstRow = useRef(false);
  useEffect(() => {
    if (shown.current.allRows !== allRows || shown.current.page !== page) {
      shown.current = { allRows, page };
      atOldPlace.current = true;
    }
    if (atOldPlace.current && !covered) {
      atOldPlace.current = false;
      // Whichever of the two scrolls: the rows, or on a phone the whole list.
      scroller.current?.scrollTo({ top: 0 });
      box.current?.scrollTo({ top: 0 });
    }
    if (focusFirstRow.current && allRows.length > 0) {
      focusFirstRow.current = false;
      scroller.current?.querySelector<HTMLElement>('[data-row]')?.focus({ preventScroll: true });
    }
  }, [allRows, page, covered]);

  return (
    <div
      ref={box}
      className="flex min-h-0 flex-1 flex-col max-md:overflow-y-auto max-md:overscroll-contain"
    >
      <div className="flex shrink-0 flex-col gap-1.5 border-b px-4 py-2.5 max-md:gap-0 max-md:py-1">
        <div className="flex items-center justify-between gap-3">
          {/* It takes the focus when the panel closes over an empty list (see SidePanel). */}
          <h2
            data-results-count
            tabIndex={-1}
            className="text-md font-semibold tracking-tight tabular-nums outline-none max-md:text-sm"
          >
            {en.results.count(formatInteger(allRows.length), formatInteger(total))}
          </h2>
          <Pager page={page} pages={pages} onPage={setPage} short={phone} />
        </div>
        <div className="flex items-start justify-between gap-3 max-md:items-center">
          {/* On a phone the line of the order holds the outliers, and no range of rows. */}
          <div className="flex min-w-0 flex-col gap-1.5">
            <p className="flex h-6 items-center text-xs tabular-nums text-muted-foreground max-md:hidden">
              {rows.length > 0 &&
                en.results.rowRange(formatInteger(start + 1), formatInteger(start + rows.length))}
            </p>
            {outliers > 0 && (
              <p className="flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
                {filters.outl
                  ? en.results.outliersShown(formatInteger(outliers))
                  : en.results.outliersHidden(formatInteger(outliers))}
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  aria-label={
                    filters.outl ? en.results.hideOutliersLabel : en.results.showOutliersLabel
                  }
                  onClick={() => setFilters({ outl: !filters.outl })}
                  className="h-auto px-0 underline decoration-primary/40 underline-offset-[3px] hover:decoration-primary max-md:min-h-11 max-md:min-w-11"
                >
                  {filters.outl ? en.results.hideOutliers : en.results.showOutliers}
                </Button>
              </p>
            )}
          </div>
          <Select
            value={sort}
            onValueChange={(next) => {
              const key = SORT_KEYS.find((option) => option === next);
              if (key) {
                setSort(key);
              }
            }}
          >
            <SelectTrigger
              size="sm"
              aria-label={en.results.sortLabel}
              className="-my-0.5 shrink-0 gap-1 pr-1.5 text-xs max-md:my-0 max-md:text-sm"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="end">
              <SelectGroup>
                {SORT_KEYS.map((key) => (
                  <SelectItem key={key} value={key}>
                    {en.results.sort[key]}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
        {dropped > 0 && (
          <p className="text-xs tabular-nums text-destructive">
            {en.shell.droppedRows(formatInteger(dropped))}
          </p>
        )}
      </div>
      {allRows.length === 0 && (
        <div className="flex flex-col items-start gap-3 px-4 py-6 text-sm">
          <p className="text-foreground-soft">
            {filtered ? en.results.none : en.results.noneAtAll}
          </p>
          {filtered && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                focusFirstRow.current = true;
                clearFilters();
              }}
            >
              {en.filters.clear}
            </Button>
          )}
        </div>
      )}
      <ul
        ref={scroller}
        data-rows
        aria-label={en.panel.results}
        hidden={allRows.length === 0}
        className="min-h-0 flex-1 max-md:flex-none md:overflow-y-auto md:overscroll-contain"
      >
        {rows.map((row, index) => (
          <ListingCard
            key={row.id}
            listing={row}
            firstTabStop={index === 0 && !activeOnPage}
            onOpen={(id) => select({ id, loc: null })}
          />
        ))}
      </ul>
      {/* The pager above has scrolled away by the time the last row of a phone's list shows. */}
      {phone && pages > 1 && (
        <div className="flex shrink-0 justify-center px-4 py-2">
          <Pager page={page} pages={pages} onPage={setPage} short atEnd />
        </div>
      )}
    </div>
  );
}
