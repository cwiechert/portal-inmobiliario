// What the list and the table of the results both have around their rows: the count, the lines
// about the outliers and the discarded listings, and what takes the place of the rows while
// there are none.
import { cn } from 'cn';
import { type RefObject, useEffect, useRef } from 'react';
import type { ApiErrorCode } from '@/api/types';
import { Button } from '@/components/ui/button';
import { useLoadProgress } from '@/data/listings';
import type { Operation } from '@/data/schema';
import { activeGroups, type Filters } from '@/domain/filters';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';
import { useUrlState } from '@/state/urlState';

/**
 * Why the listings of the mode on screen are not there, while the rest of the app is: they are
 * on their way (`failed` is null), or they could not be loaded.
 */
export type Waiting = { failed: null } | { failed: ApiErrorCode; retry: () => void };

/**
 * ` 3.000 of 4.752`, after "Loading listings for sale…": how many have arrived. Nothing before
 * the first of them, nor when there are none to come.
 */
export function LoadedSoFar({ operation }: { operation: Operation }) {
  const progress = useLoadProgress((state) => state[operation]);
  if (progress === null || progress.total === 0) {
    return null;
  }
  return ` ${en.shell.loadedSoFar(formatInteger(progress.read), formatInteger(progress.total))}`;
}

/**
 * How many listings the filters keep, in strong type, and after it of how many; or, while there
 * are none to count, that they are loading or could not be loaded. Two pieces of text, for a
 * parent that puts one next to the other or under it.
 */
export function CountText(props: { shown: number; total: number; waiting: Waiting | null }) {
  const { shown, total, waiting } = props;
  const { op, filters } = useUrlState();
  const strong = 'font-semibold tracking-tight';
  if (waiting !== null) {
    return (
      <span className={strong}>
        {waiting.failed !== null ? en.shell.listingsNotLoaded(op) : en.shell.loadingListings(op)}
        {waiting.failed === null && <LoadedSoFar operation={op} />}
      </span>
    );
  }
  const { mine, type } = filters;
  const { results } = en;
  const count = formatInteger(shown);
  const all = formatInteger(total);
  return (
    <>
      <span className={`${strong} max-w-full truncate`}>
        {mine === null ? results.count(count, type ?? 'any', op) : results.countInView(count, mine)}
      </span>
      {shown !== total && (
        <>
          {' '}
          <span className="truncate text-sm font-normal text-muted-foreground max-lg:text-xs">
            {mine === null ? results.ofActive(all) : results.ofAll(all)}
          </span>
        </>
      )}
    </>
  );
}

/**
 * That text as the heading of the results: in the bar at the top, or over the list of a phone.
 * Where both pieces do not fit on a line, the second goes under the first. It takes the focus
 * when a panel closes and there is no row to return to (see SidePanel), and when "Retry" goes
 * away.
 */
export function ResultsCount(props: Parameters<typeof CountText>[0]) {
  return (
    <h2
      data-results-count
      tabIndex={-1}
      className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 text-xl/6 tabular-nums outline-none max-lg:text-md/5"
    >
      <CountText {...props} />
    </h2>
  );
}

/** Gives the focus to the count of the results, of which there is one on screen. */
export function focusCount() {
  document.querySelector<HTMLElement>('[data-results-count]')?.focus({ preventScroll: true });
}

/** `Listings 101 to 200`: the rows of the page, counted from `start` (from 0). */
export function RowRange({ start, count }: { start: number; count: number }) {
  if (count === 0) {
    return null;
  }
  return (
    <p className="text-xs tabular-nums text-muted-foreground max-md:hidden">
      {en.results.rowRange(formatInteger(start + 1), formatInteger(start + count))}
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
        onClick={() => {
          // The line goes away with the view it leaves, and this button with it: the count,
          // which now says how many are discarded, takes the focus.
          focusCount();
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
 * The sentence for a view that holds no listing whatever the other filters, or null when it
 * holds some. `total` is how many the view of the marks (`mine`) is about: without a view, or
 * with the one of everything, none means that the mode itself is empty.
 */
export function emptyViewText(
  total: number,
  mine: Filters['mine'],
  operation: Operation,
): string | null {
  if (total > 0) {
    return null;
  }
  return mine === null || mine === 'all'
    ? en.results.noneAtAll[operation]
    : en.results.noneInView[mine](operation);
}

/**
 * In the place of the rows when no listing matches: that the filters are too narrow, or that
 * the view is empty (`emptyViewText`). `onClear` is called as "Clear filters" is pressed: the
 * button goes away with this message, so the caller places the focus. An empty mode has no
 * such button: no filter hides anything there.
 */
export function NoResults({ total, onClear }: { total: number; onClear: () => void }) {
  const { op, filters, clearFilters } = useUrlState();
  const emptyMode = total === 0 && (filters.mine === null || filters.mine === 'all');
  return (
    <div className="flex flex-col items-start gap-3 px-4 py-6 text-sm">
      <p className="text-foreground-soft">
        {emptyViewText(total, filters.mine, op) ?? en.results.none}
      </p>
      {activeGroups(filters).length > 0 && !emptyMode && (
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

/** In the place of the rows when the listings of the mode could not be loaded. */
export function NotLoaded({ waiting }: { waiting: Waiting }) {
  if (waiting.failed === null) {
    return null;
  }
  return (
    <div className="flex flex-col items-start gap-3 px-4 py-6 text-sm">
      <p className="text-destructive">{en.errors[waiting.failed]}</p>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          // The button goes away while they load again: the heading, which then says so, takes
          // the focus.
          focusCount();
          waiting.retry();
        }}
      >
        {en.shell.retry}
      </Button>
    </div>
  );
}

/**
 * Another mode, another page, another order or other filters: the rows start at their top
 * again. Not when the same list changes under the reader (a listing gets a mark, or leaves
 * because it was discarded): the rows then stay where they are. Rows that are covered are
 * hidden and cannot be scrolled, nor can those that have not arrived, so they do once they
 * show. `rowCount` is how many listings the list holds, on all its pages; `scroller` is the box
 * that holds the rows; `outer` is a second box that may scroll them (the phone's list).
 *
 * Returns the `onClear` of `NoResults`: once it was called, the focus goes to the first row of
 * the results that the button gave, or to their count when there is none.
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
    if (atOldPlace.current && !covered && rowCount > 0) {
      atOldPlace.current = false;
      scroller.current?.scrollTo({ top: 0 });
      outer?.current?.scrollTo({ top: 0 });
    }
    if (focusFirstRow.current) {
      focusFirstRow.current = false;
      const first = scroller.current?.querySelector<HTMLElement>('[data-row]');
      if (first) {
        first.focus({ preventScroll: true });
      } else {
        focusCount();
      }
    }
  }, [filters, sort, rowCount, page, covered, scroller, outer]);
  return () => {
    focusFirstRow.current = true;
  };
}
