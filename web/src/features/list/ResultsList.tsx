import { useEffect, useRef } from 'react';
import type { ListingRow } from '@/data/schema';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';
import { useHasActiveRow } from '@/state/uiStore';
import { clampPage, LIST_PAGE_SIZE, useUrlState } from '@/state/urlState';
import { ListingCard } from './ListingCard';
import { Pager } from './Pager';

type Props = {
  rows: readonly ListingRow[];
  /** Rows the server sent that could not be read. */
  dropped: number;
};

/** The listings, 100 per page; the page number lives in the URL (`?p=`). */
export function ResultsList({ rows: allRows, dropped }: Props) {
  const { p, select, setPage } = useUrlState();
  const pages = Math.max(1, Math.ceil(allRows.length / LIST_PAGE_SIZE));
  const page = clampPage(p, allRows.length, LIST_PAGE_SIZE);
  const start = (page - 1) * LIST_PAGE_SIZE;
  const rows = allRows.slice(start, start + LIST_PAGE_SIZE);
  // Without a row the keyboard has been on, the first one is in the Tab order.
  const activeOnPage = useHasActiveRow(rows);

  // A new page starts at its top.
  const scroller = useRef<HTMLUListElement>(null);
  const shownPage = useRef(page);
  useEffect(() => {
    if (shownPage.current !== page) {
      shownPage.current = page;
      scroller.current?.scrollTo({ top: 0 });
    }
  }, [page]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-2 border-b px-4 py-3">
        <p className="text-sm tabular-nums">
          <strong className="font-semibold">
            {en.shell.activeListings(formatInteger(allRows.length))}
          </strong>
          {dropped > 0 && (
            <span className="text-destructive">
              {' '}
              · {en.shell.droppedRows(formatInteger(dropped))}
            </span>
          )}
        </p>
        <Pager page={page} pages={pages} onPage={setPage} />
        <p className="text-xs tabular-nums text-muted-foreground">
          {en.shell.rowRange(
            formatInteger(rows.length === 0 ? 0 : start + 1),
            formatInteger(start + rows.length),
            formatInteger(allRows.length),
          )}
        </p>
      </div>
      <ul
        ref={scroller}
        data-rows
        aria-label={en.panel.results}
        className="min-h-0 flex-1 md:overflow-y-auto"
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
    </div>
  );
}
