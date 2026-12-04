// View state that lives in the URL, so a reload or a copied link shows the same thing. The only
// module that imports nuqs (besides the adapter in main.tsx). Keys are added in the milestone
// that needs them (design 4.5).
import {
  createParser,
  createSerializer,
  parseAsInteger,
  parseAsStringLiteral,
  useQueryStates,
} from 'nuqs';

export const VIEWS = ['map', 'table'] as const;
export type View = (typeof VIEWS)[number];

/** A non-blank string: `?id=` or `?id=%20` counts as absent. */
const parseAsKey = createParser({
  parse: (value: string) => (value.trim() === '' ? null : value),
  serialize: String,
});

export const urlParsers = {
  /** Map or table view. */
  v: parseAsStringLiteral(VIEWS).withDefault('map'),
  /** The listing open in the detail panel. */
  id: parseAsKey,
  /** The location (several listings at one point) open in the group panel. */
  loc: parseAsKey,
  /** The page of the list and the table, from 1. */
  p: parseAsInteger.withDefault(1),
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

// True while the current history entry is the one select() pushed to open the panel. Closing then
// goes back instead of replacing, so the history holds no duplicate entry and one Back is enough.
let panelEntryPushed = false;
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    panelEntryPushed = false;
  });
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
      panelEntryPushed = true;
    }
    void setState(next, { history: mode });
  };

  const setView = (view: View) => {
    panelEntryPushed = false; // a newer entry sits on top; Back must not undo it
    void setState({ v: view }, { history: 'push' });
  };

  const setPage = (page: number) => {
    panelEntryPushed = false;
    void setState({ p: page }, { history: 'push' });
  };

  return { ...state, select, setView, setPage };
}
