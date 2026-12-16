import { cn } from 'cn';
import { type ReactNode, useEffect, useMemo, useRef } from 'react';
import { rowSelector } from '@/app/listKeyboard';
import { clearRowHover } from '@/app/useRowHover';
import { Segmented } from '@/components/Segmented';
import type { ListingRow } from '@/data/schema';
import type { LocationGroup } from '@/domain/locations';
import { membersByPrice } from '@/domain/selection';
import { ResultsList } from '@/features/list/ResultsList';
import { focusCount, type Waiting } from '@/features/list/resultsParts';
import { en } from '@/i18n/en';
import { useIsPhone } from '@/lib/useIsPhone';
import { useCompareStore } from '@/state/compareStore';
import { useUiStore } from '@/state/uiStore';
import { TABS, useUrlState } from '@/state/urlState';
import { DetailPanel } from './DetailPanel';
import { GroupPanel } from './GroupPanel';

type Props = {
  /** The open listing and the open location; null also while the listings are not there. */
  id: string | null;
  loc: string | null;
  /** The listings the filters keep, in the order of the list. */
  rows: readonly ListingRow[];
  /** How many listings the view of the marks is about, whatever the other filters. */
  total: number;
  /** How many outliers the other filters keep: hidden by default, or shown. */
  outliers: number;
  /** How many discarded listings the everyday view hides. */
  discarded: number;
  dropped: number;
  /** Set while the listings of the mode are not there. */
  waiting: Waiting | null;
  /** Every loaded listing: an open one stays readable when it stops matching the filters. */
  byId: ReadonlyMap<string, ListingRow>;
  /** The locations of the listings the filters keep. */
  groupByKey: ReadonlyMap<string, LocationGroup>;
  /** The locations of the listings the view of the marks is about. */
  allGroupByKey: ReadonlyMap<string, LocationGroup>;
  /**
   * True in the table view of a computer: the results are the table next to this column, so
   * the column holds only what is open, or the analysis, under the small map.
   */
  tableView: boolean;
  /** What the matching listings have in common. It is worked out only where it shows. */
  analysis: ReactNode;
};

type Shown = 'results' | 'listing' | 'building';

const NO_MEMBERS: ListingRow[] = [];

/** The row the first Tab into a list lands on (ListingCard gives it `tabindex="0"`). */
const TAB_STOP_ROW = '[data-row][tabindex="0"]';

function focusRow(row: HTMLElement) {
  row.focus({ preventScroll: true });
  // Within the box that scrolls the rows: their own, or on a phone the one around the whole
  // list. The page itself never scrolls, so nothing else moves.
  row.scrollIntoView({ block: 'nearest' });
}

/**
 * The row that takes the focus when a list shows again as it was left: the one in the Tab
 * order when it is in sight, otherwise the first row that is, or in a box too low for a whole
 * row the first that shows at all. The list is not scrolled to the row, so the reader keeps
 * their place.
 */
function rowInSight(list: HTMLElement | null): HTMLElement | null {
  if (!list) {
    return null;
  }
  // The list fills this box and scrolls inside it: the box is the part of the list that shows.
  const frame = list.getBoundingClientRect();
  const inSight = (row: HTMLElement) => {
    const box = row.getBoundingClientRect();
    return box.top >= frame.top && box.bottom <= frame.bottom;
  };
  const showsAtAll = (row: HTMLElement) => {
    const box = row.getBoundingClientRect();
    return box.bottom > frame.top && box.top < frame.bottom;
  };
  const tabStop = list.querySelector<HTMLElement>(TAB_STOP_ROW);
  if (tabStop && inSight(tabStop)) {
    return tabStop;
  }
  const rows = [...list.querySelectorAll<HTMLElement>('[data-row]')];
  return rows.find(inSight) ?? rows.find(showsAtAll) ?? tabStop;
}

/**
 * The column next to the map. It shows the results; a selected listing (`?id=`) or building
 * (`?loc=`) covers them, and the list keeps its place underneath for when the panel closes.
 * On a phone the column takes the place of the map (`phoneViewOf`), and a selected listing or
 * building covers the whole screen. In the table view of a computer the results are the table:
 * the column, under the small map, shows what is open, or else the analysis of the results.
 * Next to the big map, and on a phone, the analysis takes the place of the list (`?tab=`).
 */
export function SidePanel(props: Props) {
  const { id, loc, rows, total, outliers, discarded, dropped, waiting, byId, groupByKey } = props;
  const { allGroupByKey, tableView } = props;
  const { op, tab, phoneView, filters, sort, select, setTab } = useUrlState();
  const phone = useIsPhone();
  const hasPicks = useCompareStore((state) => state.picked[op].length > 0);
  const analysis = tableView || (phone ? phoneView : tab) === 'analysis';
  let shown: Shown = 'results';
  if (id !== null) {
    shown = 'listing';
  } else if (loc !== null) {
    shown = 'building';
  }
  const open = shown !== 'results';
  // The phone's map view shows nothing of this column until something is opened.
  const offScreen = phone && phoneView === 'map' && !open;
  const resultIds = useMemo(() => rows.map((row) => row.id), [rows]);
  // The listings of the open building that the filters keep, in the order of its list.
  const members = useMemo(
    () => (loc === null ? NO_MEMBERS : membersByPrice(groupByKey.get(loc), byId)),
    [loc, groupByKey, byId],
  );
  const list = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => clearRowHover, []);

  // The listing the keyboard returns to left the results (it was discarded, in its panel or
  // from its row): from now on that is the listing that took its place, in the list of its
  // building when that is the one open. Not after other filters or another order, which give
  // other results.
  const lists = useRef({ rows, members, filters, sort });
  /** The hand-over made for the open listing, whose panel stayed: undone if it comes back. */
  const handedOn = useRef<{ from: string; to: string | null } | null>(null);
  useEffect(() => {
    const was = lists.current;
    lists.current = { rows, members, filters, sort };
    const { activeRowId, setActiveRow } = useUiStore.getState();
    // The open listing left the results and is in them again (its star was pressed again in
    // its panel, or the change that took it away could not be saved), and the keyboard was not
    // moved meanwhile: it returns to that listing, as it does when nothing happened.
    const back = handedOn.current;
    if (back !== null && (back.from !== id || back.to !== activeRowId)) {
      handedOn.current = null;
    } else if (back !== null && rows.some((row) => row.id === back.from)) {
      handedOn.current = null;
      setActiveRow(back.from);
      return;
    }
    if (was.rows === rows || was.filters !== filters || was.sort !== sort) {
      return;
    }
    const isActive = (row: ListingRow) => row.id === activeRowId;
    if (activeRowId === null || rows.some(isActive) || !was.rows.some(isActive)) {
      return;
    }
    const inBuilding = members.length > 0 && was.members.some(isActive);
    const [before, now] = inBuilding ? [was.members, members] : [was.rows, rows];
    const place = before.findIndex(isActive);
    const next = (now[place] ?? now[place - 1])?.id ?? null;
    // The hand-over of the open listing; or the row it was handed to leaves in turn (a mark
    // made elsewhere, a "Retry"), and the hand-over that is still owed goes on with it.
    const owed = handedOn.current;
    if (activeRowId === id) {
      handedOn.current = { from: activeRowId, to: next };
    } else if (owed !== null) {
      handedOn.current = { from: owed.from, to: next };
    }
    setActiveRow(next);
  }, [rows, members, filters, sort, id]);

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
      // The other mode was chosen, which closes what was open: the choice keeps the focus.
      if (document.activeElement?.closest('[data-mode-selector]')) {
        return;
      }
      // The table view: its rows are next to this column and stayed in sight. Back on the row
      // of the listing that was open; when that row is on another page, on the count.
      if (tableView) {
        const table = document.querySelector<HTMLElement>('[data-table]');
        const row = rowIn(table, active);
        if (row) {
          focusRow(row);
        } else {
          focusCount();
        }
        return;
      }
      // The list is behind the analysis: none of its rows can take the focus.
      if (analysis) {
        focusCount();
        return;
      }
      // The phone's map view has no list: back on the card that opened the panel. With no card
      // (a link opened the listing), on the button under the map that leads to the list.
      if (list.current?.closest('[hidden]')) {
        const target =
          document.querySelector<HTMLElement>('[data-map-card]') ??
          document.querySelector<HTMLElement>('[data-see-list]');
        target?.focus({ preventScroll: true });
        return;
      }
      // Back on the listing that was open; if it is on another page, on the row it started from.
      const row = rowIn(list.current, active) ?? rowIn(list.current, rowBefore.current);
      if (row) {
        focusRow(row);
      } else {
        // The first row of the page; with no row at all (the filters keep nothing), the count.
        const first = list.current?.querySelector<HTMLElement>(TAB_STOP_ROW);
        if (first) {
          first.focus({ preventScroll: true });
        } else {
          focusCount();
        }
      }
      return;
    }
    // A row under the pointer was hidden or removed without the pointer leaving it. The rows
    // of the table stay where they are.
    if (!tableView) {
      clearRowHover();
    }
    // From a listing back to its building: on that listing's row.
    const row = was === 'listing' ? rowIn(panel.current, active) : null;
    if (row) {
      focusRow(row);
    } else {
      panel.current?.focus({ preventScroll: true });
    }
  }, [shown, id, tableView, analysis]);

  // The phone's list took the place of the map, and the button under the map that asked for it
  // went with the map: the focus goes to the list, on a row that shows (the list may be
  // scrolled, or back at its top with the Tab order still on a row far down). The "List"
  // choice of the bar stays, and keeps it.
  const wasOffScreen = useRef(offScreen);
  useEffect(() => {
    const was = wasOffScreen.current;
    wasOffScreen.current = offScreen;
    const focused = document.activeElement;
    const lost = focused === null || focused === document.body || focused.closest('[inert]');
    if (phone && was && !offScreen && !open && lost) {
      const row = analysis ? null : rowInSight(list.current);
      if (row) {
        row.focus({ preventScroll: true });
      } else {
        focusCount();
      }
    }
  }, [phone, offScreen, open, analysis]);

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
      aria-label={tableView ? en.panel.selection : en.panel.label}
      hidden={offScreen}
      // From 768 px it is the right column of the shell's grid: next to the map, or under it.
      // In a low window (`low:`) what is open takes the whole column, over the small map,
      // which `AppShell` hides meanwhile: half of that column is too little for a listing, and
      // what did not fit made the page scroll.
      className={cn(
        'flex min-h-0 flex-col bg-background max-md:absolute max-md:inset-0 md:col-start-2 md:border-l',
        tableView ? 'md:row-start-2' : 'md:row-start-1',
        tableView && open && 'md:low:row-start-1 md:low:row-end-3',
      )}
    >
      <div ref={list} hidden={open} className="flex min-h-0 flex-1 flex-col">
        {!phone && !tableView && (
          <Segmented
            label={en.analysis.tabs.label}
            look="tabs"
            size="small"
            value={tab}
            options={TABS.map((value) => ({ value, label: en.analysis.tabs[value] }))}
            onChange={setTab}
            className="w-full shrink-0 rounded-none border-b px-4"
          />
        )}
        {/* Hidden behind the analysis, the list keeps its page and its place. */}
        {!tableView && (
          <div hidden={analysis} className="flex min-h-0 flex-1 flex-col">
            <ResultsList
              rows={rows}
              total={total}
              outliers={outliers}
              discarded={discarded}
              dropped={dropped}
              waiting={waiting}
              covered={open || offScreen || analysis}
              counted={!analysis}
            />
          </div>
        )}
        {analysis && props.analysis}
      </div>
      {open && (
        <section
          ref={panel}
          tabIndex={-1}
          aria-label={id !== null ? en.panel.listing : en.panel.building}
          className={cn(
            'flex min-h-0 flex-1 flex-col bg-background outline-none max-md:fixed max-md:inset-0 max-md:z-40',
            // The bar of the picked listings stays in sight at the foot of the screen (`h-14`).
            hasPicks && 'max-md:bottom-14',
          )}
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
              members={members}
              activeHere={allGroupByKey.get(loc ?? '')?.ids.length ?? 0}
            />
          )}
        </section>
      )}
    </section>
  );
}
