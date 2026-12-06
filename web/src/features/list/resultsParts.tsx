// What the list and the table of the results both show around their rows: the count, which
// rows of it are on the page, the line about the outliers, and the message of an empty result.
import { type RefObject, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { activeGroups } from '@/domain/filters';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';
import { useUrlState } from '@/state/urlState';

/**
 * How many listings the filters keep, as the heading of the results. It takes the focus when
 * a panel closes and there is no row to return to (see SidePanel).
 */
export function ResultsCount({ shown, total }: { shown: number; total: number }) {
  return (
    <h2
      data-results-count
      tabIndex={-1}
      className="text-md font-semibold tracking-tight tabular-nums outline-none max-md:text-sm"
    >
      {en.results.count(formatInteger(shown), formatInteger(total))}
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
 * In the place of the rows when no listing matches. `onClear` is called as "Clear filters" is
 * pressed: the button goes away with this message, so the caller places the focus.
 */
export function NoResults({ onClear }: { onClear: () => void }) {
  const { filters, clearFilters } = useUrlState();
  const filtered = activeGroups(filters).length > 0;
  return (
    <div className="flex flex-col items-start gap-3 px-4 py-6 text-sm">
      <p className="text-foreground-soft">{filtered ? en.results.none : en.results.noneAtAll}</p>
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
 * Another page, another order or other filters: the rows start at their top again. Rows that
 * are covered are hidden and cannot be scrolled, so they do when they show again. `scroller` is
 * the box that holds the rows; `outer` is a second box that may scroll them (the phone's list).
 *
 * Returns the `onClear` of `NoResults`: once it was called, the focus goes to the first row as
 * soon as there is one.
 */
export function useStartAtTop(
  allRows: readonly unknown[],
  page: number,
  covered: boolean,
  scroller: RefObject<HTMLElement | null>,
  outer?: RefObject<HTMLElement | null>,
): () => void {
  const shown = useRef({ allRows, page });
  const atOldPlace = useRef(false);
  const focusFirstRow = useRef(false);
  useEffect(() => {
    if (shown.current.allRows !== allRows || shown.current.page !== page) {
      shown.current = { allRows, page };
      atOldPlace.current = true;
    }
    if (atOldPlace.current && !covered) {
      atOldPlace.current = false;
      scroller.current?.scrollTo({ top: 0 });
      outer?.current?.scrollTo({ top: 0 });
    }
    if (focusFirstRow.current && allRows.length > 0) {
      focusFirstRow.current = false;
      scroller.current?.querySelector<HTMLElement>('[data-row]')?.focus({ preventScroll: true });
    }
  }, [allRows, page, covered, scroller, outer]);
  return () => {
    focusFirstRow.current = true;
  };
}
