import { useRef } from 'react';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ListingRow } from '@/data/schema';
import { SORT_KEYS } from '@/domain/sort';
import { en } from '@/i18n/en';
import { useIsPhone } from '@/lib/useIsPhone';
import { useHasActiveRow } from '@/state/uiStore';
import { listPage, useUrlState } from '@/state/urlState';
import { ListingCard } from './ListingCard';
import { Pager } from './Pager';
import {
  DiscardedNote,
  DroppedNote,
  NoResults,
  NotLoaded,
  OutliersNote,
  ResultsCount,
  RowRange,
  useStartAtTop,
  type Waiting,
} from './resultsParts';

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
  /** True while the list is not on screen: a panel covers it, or the phone shows the map. */
  covered: boolean;
};

/**
 * The results, 100 per page; the page number lives in the URL (`?p=`), like the order. From
 * 768 px the rows scroll under the heading; on a phone the heading scrolls away with them, and
 * the pages can be turned at the end of the list too.
 */
export function ResultsList(props: Props) {
  const { rows: allRows, total, outliers, discarded, dropped, waiting, covered } = props;
  const { p, sort, select, setPage, setSort } = useUrlState();
  const phone = useIsPhone();
  const { page, pages, start, rows } = listPage(allRows, p);
  // Without a row the keyboard has been on, the first one is in the Tab order.
  const activeOnPage = useHasActiveRow(rows);

  // Whichever of the two scrolls: the rows, or on a phone the whole list.
  const box = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLUListElement>(null);
  const focusFirstRowNext = useStartAtTop(allRows.length, page, covered, scroller, box);

  return (
    <div
      ref={box}
      className="flex min-h-0 flex-1 flex-col max-md:overflow-y-auto max-md:overscroll-contain"
    >
      <div className="flex shrink-0 flex-col gap-1.5 border-b px-4 py-2.5 max-md:gap-0 max-md:py-1">
        {/* As high without the pager, which an empty list has no use for. */}
        <div className="flex min-h-7 items-center justify-between gap-3 max-md:min-h-11">
          <ResultsCount shown={allRows.length} total={total} waiting={waiting} />
          {allRows.length > 0 && <Pager page={page} pages={pages} onPage={setPage} short={phone} />}
        </div>
        {/* The range of rows and the order, and under them, across the heading, what the view
            hides: there the two notes share a line, so the first discard (whose place is kept,
            see DiscardedNote) leaves the rows where they are. On a phone the line of the order
            holds the outliers, and no range of rows. */}
        <div className="flex items-center justify-between gap-x-3 gap-y-1.5 md:flex-wrap">
          <RowRange start={start} count={rows.length} />
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 md:order-last md:basis-full md:empty:hidden">
            <OutliersNote outliers={outliers} />
            <DiscardedNote discarded={discarded} />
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
        <DroppedNote dropped={dropped} />
      </div>
      {waiting !== null ? (
        <NotLoaded waiting={waiting} />
      ) : (
        allRows.length === 0 && <NoResults total={total} onClear={focusFirstRowNext} />
      )}
      <ul
        ref={scroller}
        data-rows
        // A row that leaves a page with another one after it is replaced from that one.
        data-refilled={page < pages ? '' : undefined}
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
