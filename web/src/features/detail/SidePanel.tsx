import { useEffect, useMemo, useRef } from 'react';
import { rowSelector } from '@/app/listKeyboard';
import { clearRowHover } from '@/app/useRowHover';
import type { ListingRow } from '@/data/schema';
import type { LocationGroup } from '@/domain/locations';
import { membersByPrice } from '@/domain/selection';
import { ResultsList } from '@/features/list/ResultsList';
import { en } from '@/i18n/en';
import { useUiStore } from '@/state/uiStore';
import { useUrlState } from '@/state/urlState';
import { DetailPanel } from './DetailPanel';
import { GroupPanel } from './GroupPanel';

type Props = {
  /** The listings the filters keep, in the order of the list. */
  rows: readonly ListingRow[];
  /** How many active listings there are, whatever the filters. */
  total: number;
  /** How many outliers the other filters keep: hidden by default, or shown. */
  outliers: number;
  dropped: number;
  /** Every active listing: an open one stays readable when it stops matching the filters. */
  byId: ReadonlyMap<string, ListingRow>;
  /** The locations of the listings the filters keep. */
  groupByKey: ReadonlyMap<string, LocationGroup>;
  /** The locations of every active listing. */
  allGroupByKey: ReadonlyMap<string, LocationGroup>;
};

type Shown = 'results' | 'listing' | 'building';

/** The row the first Tab into a list lands on (ListingCard gives it `tabindex="0"`). */
const TAB_STOP_ROW = '[data-row][tabindex="0"]';

function focusRow(row: HTMLElement) {
  row.focus({ preventScroll: true });
  // Only when the list scrolls in its own box; on a phone the whole page would jump.
  const scroller = row.closest('[data-rows]');
  if (scroller && scroller.scrollHeight > scroller.clientHeight) {
    row.scrollIntoView({ block: 'nearest' });
  }
}

/**
 * The column next to the map. It shows the results; a selected listing (`?id=`) or building
 * (`?loc=`) covers them, and the list keeps its place underneath for when the panel closes.
 */
export function SidePanel(props: Props) {
  const { rows, total, outliers, dropped, byId, groupByKey, allGroupByKey } = props;
  const { id, loc, select } = useUrlState();
  let shown: Shown = 'results';
  if (id !== null) {
    shown = 'listing';
  } else if (loc !== null) {
    shown = 'building';
  }
  const open = shown !== 'results';
  const resultIds = useMemo(() => rows.map((row) => row.id), [rows]);
  const list = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => clearRowHover, []);

  // What is shown changed: the control that had the keyboard focus is gone, so the focus is
  // placed again. Previous and Next keep it (same panel, another listing).
  const shownBefore = useRef(shown);
  /** The row of the results the keyboard was on when the panel opened. */
  const rowBefore = useRef<string | null>(null);
  useEffect(() => {
    const was = shownBefore.current;
    shownBefore.current = shown;
    if (was === 'results' && shown !== 'results') {
      rowBefore.current = useUiStore.getState().activeRowId;
    }
    // The open listing is where the keyboard returns to, also when it was chosen on the map.
    if (id !== null) {
      useUiStore.getState().setActiveRow(id);
    }
    if (was === shown) {
      return;
    }
    const rowIn = (box: HTMLElement | null, rowId: string | null) =>
      rowId === null ? null : (box?.querySelector<HTMLElement>(rowSelector(rowId)) ?? null);
    const active = useUiStore.getState().activeRowId;

    if (shown === 'results') {
      // Back on the listing that was open; if it is on another page, on the row it started from.
      const row = rowIn(list.current, active) ?? rowIn(list.current, rowBefore.current);
      if (row) {
        focusRow(row);
      } else {
        // The first row of the page; with no row at all (the filters keep nothing), the count.
        const fallback =
          list.current?.querySelector<HTMLElement>(TAB_STOP_ROW) ??
          list.current?.querySelector<HTMLElement>('[data-results-count]');
        fallback?.focus({ preventScroll: true });
      }
      return;
    }
    // A row under the pointer was hidden or removed without the pointer leaving it.
    clearRowHover();
    // From a listing back to its building: on that listing's row.
    const row = was === 'listing' ? rowIn(panel.current, active) : null;
    if (row) {
      focusRow(row);
    } else {
      panel.current?.focus({ preventScroll: true });
    }
  }, [shown, id]);

  // Esc closes the panel; from a listing opened in a building's list it goes back to that list.
  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        select(id !== null && loc !== null ? { id: null, loc } : { id: null, loc: null });
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  });

  return (
    // A section, not an aside: this is the main content, and it sits inside <main>.
    <section
      aria-label={en.panel.label}
      className="flex min-h-0 flex-col border-t md:w-[420px] md:shrink-0 md:border-t-0 md:border-l"
    >
      <div ref={list} hidden={open} className="flex min-h-0 flex-1 flex-col">
        <ResultsList rows={rows} total={total} outliers={outliers} dropped={dropped} />
      </div>
      {open && (
        <section
          ref={panel}
          tabIndex={-1}
          aria-label={id !== null ? en.panel.listing : en.panel.building}
          className="flex min-h-0 flex-1 flex-col outline-none"
        >
          {id !== null ? (
            <DetailPanel
              id={id}
              loc={loc}
              resultIds={resultIds}
              byId={byId}
              groupByKey={groupByKey}
            />
          ) : (
            <GroupPanel
              // A new list per building, so it starts at its top.
              key={loc}
              locKey={loc ?? ''}
              members={membersByPrice(groupByKey.get(loc ?? ''), byId)}
              activeHere={allGroupByKey.get(loc ?? '')?.ids.length ?? 0}
            />
          )}
        </section>
      )}
    </section>
  );
}
