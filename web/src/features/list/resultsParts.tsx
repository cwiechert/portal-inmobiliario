// What the list and the table of the results both show around their rows: the count, which
// rows of it are on the page, the lines about the outliers and the discarded listings, and the
// message of an empty result.
import { cn } from 'cn';
import { type RefObject, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { activeGroups } from '@/domain/filters';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';
import { useUrlState } from '@/state/urlState';

/**
 * How many listings the filters keep, of how many the view of the marks is about, as the
 * heading of the results. It takes the focus when a panel closes and there is no row to return
 * to (see SidePanel).
 */
export function ResultsCount({ shown, total }: { shown: number; total: number }) {
  const { filters } = useUrlState();
  return (
    <h2
      data-results-count
      tabIndex={-1}
      className="text-md font-semibold tracking-tight tabular-nums outline-none max-md:text-sm"
    >
      {en.results.count(formatInteger(shown), formatInteger(total), filters.mine ?? 'none')}
    </h2>
  );
}

/** `Listings 101 to 200`: the rows of the page, counted from `start` (from 0). */
export function RowRange({ start, count }: { start: number; count: number }) {
  return (
    <p className="flex h-6 items-center text-xs tabular-nums text-muted-foreground max-md:hidden">
      {count > 0 && en.results.rowRange(formatInteger(start + 1), formatInteger(start + count))}
    </p>
  );
}

/**
 * `3 outliers hidden · Show`, or `shown · Hide`: the outliers the other filters keep. Nothing
 * when there are none.
 */
export function OutliersNote({ outliers }: { outliers: number }) {
  const { filters, setFilters } = useUrlState();
  if (outliers === 0) {
    return null;
  }
  return (
    <p className="flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
      {filters.outl
        ? en.results.outliersShown(formatInteger(outliers))
        : en.results.outliersHidden(formatInteger(outliers))}
      <Button
        type="button"
        variant="link"
        size="xs"
        aria-label={filters.outl ? en.results.hideOutliersLabel : en.results.showOutliersLabel}
        onClick={() => setFilters({ outl: !filters.outl })}
        className="h-auto px-0 underline decoration-primary/40 underline-offset-[3px] hover:decoration-primary max-md:min-h-11 max-md:min-w-11"
      >
        {filters.outl ? en.results.hideOutliers : en.results.showOutliers}
      </Button>
    </p>
  );
}

/**
 * `2 discarded hidden · Show`: the discarded listings the everyday view leaves out, among those
 * the other filters keep. "Show" goes to the view that holds them. Nothing on a phone, where
 * the line has no room: the filters lead to them there.
 *
 * With none discarded the everyday view keeps the place of the line, unseen: the first discard
 * then adds no line to the heading, and the rows stay under the pointer for the next one. The
 * other views hide no discarded listing, and have no such line.
 */
export function DiscardedNote({ discarded }: { discarded: number }) {
  const { filters, setFilters } = useUrlState();
  const waiting = discarded === 0;
  if (waiting && filters.mine !== null) {
    return null;
  }
  return (
    <p
      aria-hidden={waiting || undefined}
      className={cn(
        'flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground max-md:hidden',
        // Out of sight, of the Tab order and of a screen reader's page, with its size kept.
        waiting && 'invisible',
      )}
    >
      {en.results.discardedHidden(formatInteger(waiting ? 1 : discarded))}
      <Button
        type="button"
        variant="link"
        size="xs"
        aria-label={en.results.showDiscardedLabel}
        onClick={(event) => {
          // The line goes away with the view it leaves, and this button with it: the count,
          // which now says how many are discarded, takes the focus.
          event.currentTarget
            .closest('section')
            ?.querySelector<HTMLElement>('[data-results-count]')
            ?.focus({ preventScroll: true });
          setFilters({ mine: 'discarded' });
        }}
        className="h-auto px-0 underline decoration-primary/40 underline-offset-[3px] hover:decoration-primary"
      >
        {en.results.showDiscarded}
      </Button>
    </p>
  );
}

/** Rows the server sent that could not be read: said in the colour of an error. */
export function DroppedNote({ dropped }: { dropped: number }) {
  if (dropped === 0) {
    return null;
  }
  return (
    <p className="text-xs tabular-nums text-destructive">
      {en.shell.droppedRows(formatInteger(dropped))}
    </p>
  );
}

/**
 * In the place of the rows when no listing matches. `total` is how many listings the view of
 * the marks is about: with none, the message says that the view is empty, not that the filters
 * are too narrow. `onClear` is called as "Clear filters" is pressed: the button goes away with
 * this message, so the caller places the focus.
 */
export function NoResults({ total, onClear }: { total: number; onClear: () => void }) {
  const { filters, clearFilters } = useUrlState();
  const filtered = activeGroups(filters).length > 0;
  let message: string = filtered ? en.results.none : en.results.noneAtAll;
  if (filters.mine !== null && total === 0) {
    message = en.results.noneInView[filters.mine];
  }
  return (
    <div className="flex flex-col items-start gap-3 px-4 py-6 text-sm">
      <p className="text-foreground-soft">{message}</p>
      {filtered && (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            onClear();
            clearFilters();
          }}
        >
          {en.filters.clear}
        </Button>
      )}
    </div>
  );
}

/**
 * Another page, another order or other filters: the rows start at their top again. Not when
 * the same list changes under the reader (a listing gets a mark, or leaves because it was
 * discarded): the rows then stay where they are. Rows that are covered are hidden and cannot be
 * scrolled, so they do when they show again. `rowCount` is how many listings the list holds, on
 * all its pages; `scroller` is the box that holds the rows; `outer` is a second box that may
 * scroll them (the phone's list).
 *
 * Returns the `onClear` of `NoResults`: once it was called, the focus goes to the first row as
 * soon as there is one.
 */
export function useStartAtTop(
  rowCount: number,
  page: number,
  covered: boolean,
  scroller: RefObject<HTMLElement | null>,
  outer?: RefObject<HTMLElement | null>,
): () => void {
  // What makes the results another list. Both keep their identity while nothing in them changes.
  const { filters, sort } = useUrlState();
  const shown = useRef({ filters, sort, page });
  const atOldPlace = useRef(false);
  const focusFirstRow = useRef(false);
  useEffect(() => {
    const was = shown.current;
    if (was.filters !== filters || was.sort !== sort || was.page !== page) {
      shown.current = { filters, sort, page };
      atOldPlace.current = true;
    }
    if (atOldPlace.current && !covered) {
      atOldPlace.current = false;
      scroller.current?.scrollTo({ top: 0 });
      outer?.current?.scrollTo({ top: 0 });
    }
    if (focusFirstRow.current && rowCount > 0) {
      focusFirstRow.current = false;
      scroller.current?.querySelector<HTMLElement>('[data-row]')?.focus({ preventScroll: true });
    }
  }, [filters, sort, rowCount, page, covered, scroller, outer]);
  return () => {
    focusFirstRow.current = true;
  };
}
