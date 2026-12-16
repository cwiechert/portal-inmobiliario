// View state that lives in the URL, so a reload or a copied link shows the same thing. The only
// module that imports nuqs (besides the adapter in main.tsx). Keys are added in the milestone
// that needs them (design 4.5).
import {
  createParser,
  createSerializer,
  debounce,
  parseAsArrayOf,
  parseAsBoolean,
  parseAsInteger,
  parseAsNumberLiteral,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from 'nuqs';
import { useMemo } from 'react';
import { type Operation, OperationSchema } from '@/data/schema';
import { cleanPicks } from '@/domain/compare';
import { BATHS, BEDS, type Filters, FURNISHED, NO_FILTERS, TYPES } from '@/domain/filters';
import { MINE } from '@/domain/marks';
import { MONEYS } from '@/domain/price';
import { CUTS } from '@/domain/priceHistory';
import { DEFAULT_SORT, SORT_KEYS, type SortKey } from '@/domain/sort';
import { decodeZone, encodeZone, sameZone } from '@/domain/zone';

export const VIEWS = ['map', 'table'] as const;
export type View = (typeof VIEWS)[number];

/** What the column next to the big map shows: the listings, or what they have in common. */
export const TABS = ['list', 'analysis'] as const;
export type Tab = (typeof TABS)[number];

/** What a phone shows, one at a time. */
export const PHONE_VIEWS = ['map', ...TABS] as const;
export type PhoneView = (typeof PHONE_VIEWS)[number];

/** `v=table` is the phone's list. The analysis shows whatever the view, as in a link to it. */
export function phoneViewOf({ v, tab }: { v: View; tab: Tab }): PhoneView {
  if (tab === 'analysis') {
    return 'analysis';
  }
  return v === 'map' ? 'map' : 'list';
}

/** The two modes of the app: the rents, and the sales. They are never shown together. */
export const OPERATIONS = OperationSchema.options;

/** A non-blank string: `?id=` or `?id=%20` counts as absent. */
const parseAsKey = createParser({
  parse: (value: string) => (value.trim() === '' ? null : value),
  serialize: String,
});

/** A whole number from zero up, written in digits only: a bound of a range. */
const parseAsAmount = createParser({
  parse: (value: string) => (/^\d{1,12}$/.test(value) ? Number(value) : null),
  serialize: String,
});

const parseAsZone = createParser({ parse: decodeZone, serialize: encodeZone, eq: sameZone });

/** The filters (design 4.8); `domain/filters.ts` says what each one means. */
const filterParsers = {
  q: parseAsString.withDefault(NO_FILTERS.q),
  type: parseAsStringLiteral(TYPES),
  pmin: parseAsAmount,
  pmax: parseAsAmount,
  cur: parseAsStringLiteral(MONEYS),
  beds: parseAsArrayOf(parseAsNumberLiteral(BEDS)).withDefault([]),
  baths: parseAsNumberLiteral(BATHS),
  amin: parseAsAmount,
  amax: parseAsAmount,
  ppmin: parseAsAmount,
  ppmax: parseAsAmount,
  furn: parseAsStringLiteral(FURNISHED),
  cut: parseAsNumberLiteral(CUTS),
  dmin: parseAsAmount,
  dmax: parseAsAmount,
  fresh: parseAsBoolean.withDefault(NO_FILTERS.fresh),
  mine: parseAsStringLiteral(MINE),
  outl: parseAsBoolean.withDefault(NO_FILTERS.outl),
  zone: parseAsZone,
};

export const urlParsers = {
  /** The mode: rents, or sales (`?op=sale`). */
  op: parseAsStringLiteral(OPERATIONS).withDefault('rent'),
  /** Map or table view. */
  v: parseAsStringLiteral(VIEWS).withDefault('map'),
  /** The list or the analysis, next to the big map. */
  tab: parseAsStringLiteral(TABS).withDefault('list'),
  /** The listing open in the detail panel. */
  id: parseAsKey,
  /** The location (several listings at one point) open in the group panel. */
  loc: parseAsKey,
  /** The page of the list and the table, from 1. */
  p: parseAsInteger.withDefault(1),
  /** The listings of the comparison that is open (`state/compareStore.ts`), by their letters. */
  cmp: parseAsArrayOf(parseAsKey).withDefault([]),
  /** The order of the results. */
  sort: parseAsStringLiteral(SORT_KEYS).withDefault(DEFAULT_SORT),
  ...filterParsers,
};

/** Builds a query string; values equal to their default are left out. */
export const serializeUrlState = createSerializer(urlParsers);

export type Selection = { id: string | null; loc: string | null };

/**
 * Opening the panel from closed adds a history entry, so Back closes it. Moving between listings
 * or locations, or closing, replaces the entry, so Back never walks through every listing seen.
 */
export function historyModeForSelection(previous: Selection, next: Selection): 'push' | 'replace' {
  const wasOpen = previous.id !== null || previous.loc !== null;
  const isOpen = next.id !== null || next.loc !== null;
  return !wasOpen && isOpen ? 'push' : 'replace';
}

/** The list and the table show at most this many listings at a time. */
export const LIST_PAGE_SIZE = 100;

/** The page to show: `requested`, kept between 1 and the last page (1 when there are no rows). */
export function clampPage(requested: number, rowCount: number, pageSize: number): number {
  const last = Math.max(1, Math.ceil(rowCount / pageSize));
  return Math.min(Math.max(1, Math.trunc(requested) || 1), last);
}

/**
 * The page of the results to show, for the list and for the table alike: which one it is, of
 * how many, where it starts among all the rows, and its rows.
 */
export function listPage<T>(allRows: readonly T[], requested: number) {
  const pages = Math.max(1, Math.ceil(allRows.length / LIST_PAGE_SIZE));
  const page = clampPage(requested, allRows.length, LIST_PAGE_SIZE);
  const start = (page - 1) * LIST_PAGE_SIZE;
  return { page, pages, start, rows: allRows.slice(start, start + LIST_PAGE_SIZE) };
}

/** The page that shows the row at `index` (from 0) of the results. */
export function pageOfIndex(index: number): number {
  return Math.floor(index / LIST_PAGE_SIZE) + 1;
}

/** While the search text is being typed, the address bar is rewritten only after this pause. */
const TYPING_PAUSE_MS = 300;
/** nuqs then writes the address a little later still (it batches its updates). */
const WRITE_MARGIN_MS = 200;
// When the search text was last typed. For a moment after that, the address does not hold it.
let typedAt = Number.NEGATIVE_INFINITY;

// True while the current history entry is the one select() pushed to open the panel. Closing then
// goes back instead of replacing, so the history holds no duplicate entry and one Back is enough.
let panelEntryPushed = false;
/** The same for the entry that openCompare() pushed. */
let compareEntryPushed = false;
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    panelEntryPushed = false;
    compareEntryPushed = false;
  });
}

/**
 * Whether an entry pushed now can be left by going back. One pushed while typed text is still on
 * its way to the address sits on an entry that never gets that text: closing must then replace.
 */
function canGoBack(): boolean {
  return performance.now() - typedAt > TYPING_PAUSE_MS + WRITE_MARGIN_MS;
}

export function useUrlState() {
  const [state, setState] = useQueryStates(urlParsers);

  const select = (next: Selection) => {
    const closing = next.id === null && next.loc === null;
    if (closing && panelEntryPushed) {
      panelEntryPushed = false;
      window.history.back(); // nuqs reads the URL again on popstate
      return;
    }
    const mode = historyModeForSelection({ id: state.id, loc: state.loc }, next);
    if (mode === 'push') {
      panelEntryPushed = canGoBack();
    }
    void setState(next, { history: mode });
  };

  const setView = (view: View) => {
    panelEntryPushed = false; // a newer entry sits on top; Back must not undo it
    void setState({ v: view }, { history: 'push' });
  };

  const setTab = (tab: Tab) => {
    panelEntryPushed = false;
    void setState({ tab }, { history: 'push' });
  };

  const setPhoneView = (view: PhoneView) => {
    panelEntryPushed = false;
    void setState(
      view === 'analysis' ? { tab: view } : { v: view === 'map' ? 'map' : 'table', tab: null },
      { history: 'push' },
    );
  };

  /** Opens the comparison of those listings, over the page: Back closes it. */
  const openCompare = (ids: readonly string[]) => {
    panelEntryPushed = false;
    compareEntryPushed = canGoBack();
    void setState({ cmp: [...ids] }, { history: 'push' });
  };

  /** A listing was taken out of the open comparison. */
  const setCompared = (ids: readonly string[]) => {
    void setState({ cmp: [...ids] }, { history: 'replace' });
  };

  const closeCompare = () => {
    if (compareEntryPushed) {
      compareEntryPushed = false;
      window.history.back();
      return;
    }
    void setState({ cmp: null }, { history: 'replace' });
  };

  /** From the comparison to one of its listings, which takes its place in the history. */
  const openFromCompare = (id: string) => {
    // The entry under it has no panel open, if none was: closing the listing goes back to it.
    panelEntryPushed = compareEntryPushed && state.id === null && state.loc === null;
    compareEntryPushed = false;
    void setState({ cmp: null, id, loc: null }, { history: 'replace' });
  };

  /** From the comparison to the map, on a phone, which shows one thing at a time. */
  const showMapFromCompare = () => {
    panelEntryPushed = false;
    compareEntryPushed = false;
    void setState({ cmp: null, id: null, loc: null, v: 'map', tab: null }, { history: 'replace' });
  };

  /**
   * The other mode: an entry of the history, so Back returns to the first one as it was. What
   * means the same in both stays (the view, the order, the zone, the bedrooms, the marks). What
   * was open is not in the other mode; a price of one says nothing about the other (nor does
   * the money it was set in), and the portal does not say whether a home for sale is furnished.
   */
  const setMode = (operation: Operation) => {
    panelEntryPushed = false;
    void setState(
      {
        ...{ op: operation, pmin: null, pmax: null, cur: null, ppmin: null, ppmax: null },
        furn: null,
        ...{ id: null, loc: null, p: null, cmp: null },
      },
      { history: 'push' },
    );
  };

  const setPage = (page: number) => {
    panelEntryPushed = false;
    void setState({ p: page }, { history: 'push' });
  };

  /**
   * The table goes to the page of the listing that was just opened. It is part of opening it,
   * so the entry is replaced: Back, or closing the panel, returns to the page before.
   */
  const followToPage = (page: number) => {
    void setState({ p: page }, { history: 'replace' });
  };

  // The filters as one object that stays the same while none of them changes (opening a listing
  // must not filter thousands of rows again). nuqs keeps the arrays it parsed or was given. The
  // mode is among them, though it is no filter: with another one the results are others, and
  // whatever tells that by this object (`useStartAtTop`, `SidePanel`) has to see it.
  const { op, q, type, pmin, pmax, cur, beds, baths, amin, amax, ppmin, ppmax } = state;
  const { furn, cut, dmin, dmax, fresh, mine, outl, zone } = state;
  const filters: Filters & { op: Operation } = useMemo(
    () => ({
      ...{ op, q, type, pmin, pmax, cur, beds, baths, amin, amax, ppmin, ppmax },
      ...{ furn, cut, dmin, dmax, fresh, mine, outl, zone },
    }),
    [
      op,
      q,
      type,
      pmin,
      pmax,
      cur,
      beds,
      baths,
      amin,
      amax,
      ppmin,
      ppmax,
      furn,
      cut,
      dmin,
      dmax,
      fresh,
      mine,
      outl,
      zone,
    ],
  );

  /**
   * Changes some filters. The history entry is replaced (Back does not undo filters one by one)
   * and the list returns to its first page. `typing` waits for a pause before the address bar is
   * rewritten; the app itself sees the change at once.
   */
  const setFilters = (change: Partial<Filters>, options: { typing?: boolean } = {}) => {
    // With the panel open, its entry now holds the new filters: closing must not go back to the
    // entry before it, which has the old ones.
    panelEntryPushed = false;
    if (options.typing) {
      typedAt = performance.now();
    }
    const { beds, ...rest } = change;
    void setState(
      // nuqs asks for an array it may keep; the filters only promise one that can be read.
      { ...rest, ...(beds ? { beds: [...beds] } : {}), p: null },
      {
        history: 'replace',
        ...(options.typing ? { limitUrlUpdates: debounce(TYPING_PAUSE_MS) } : {}),
      },
    );
  };

  /**
   * Back to no filter at all. The view, the order, the open listing and the money of the price
   * (no filter, but how it is read) stay.
   */
  const clearFilters = () => setFilters({ ...NO_FILTERS, cur });

  const setSort = (sort: SortKey) => {
    panelEntryPushed = false;
    void setState({ sort, p: null }, { history: 'replace' });
  };

  // An address may name more listings than fit, or one of them twice.
  const { cmp } = state;
  const compared = useMemo(() => cleanPicks(cmp), [cmp]);

  return {
    ...state,
    filters,
    compared,
    openCompare,
    setCompared,
    closeCompare,
    openFromCompare,
    showMapFromCompare,
    select,
    setMode,
    setView,
    setTab,
    phoneView: phoneViewOf(state),
    setPhoneView,
    setPage,
    followToPage,
    setFilters,
    clearFilters,
    setSort,
  };
}
