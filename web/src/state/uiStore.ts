// State that changes many times a second or matters only on screen: what the pointer is on,
// which row the keyboard is on, the marker tapped on a phone, the zone while it is being drawn,
// and whether the column of the filters is folded. Nothing here is saved; what must survive a
// reload is in the URL (state/urlState.ts).
import { create } from 'zustand';
import { type Corner, MAX_CORNERS, MIN_CORNERS, type Zone } from '@/domain/zone';

export type HoverSource = 'map' | 'list';

export type Hover = {
  /** The location under the pointer (map), or the location of the listing under it (list). */
  locKey: string | null;
  /** Set when the pointer is on one listing's row; null when it is on a map marker. */
  listingId: string | null;
  source: HoverSource | null;
};

const NO_HOVER: Hover = { locKey: null, listingId: null, source: null };

type UiState = {
  hover: Hover;
  /** The row the arrow keys are on, and the one focus returns to when a panel closes. */
  activeRowId: string | null;
  /** The corners of the zone being drawn on the map so far; null when none is being drawn. */
  draft: readonly Corner[] | null;
  /** Phone layout: the location tapped on the map, whose card is showing; null when none. */
  tapped: string | null;
  /** True once the column of the filters was folded, to give its room to the map. */
  columnHidden: boolean;
  setHover: (next: Hover) => void;
  /** Clears the hover only if `source` set it, so the map never clears a row's hover. */
  clearHover: (source: HoverSource) => void;
  setActiveRow: (id: string | null) => void;
  setTapped: (locKey: string | null) => void;
  toggleColumn: () => void;
  startDraft: () => void;
  addDraftCorner: (corner: Corner) => void;
  /** Leaves the drawing, whatever was drawn. */
  endDraft: () => void;
};

export const useUiStore = create<UiState>()((set) => ({
  hover: NO_HOVER,
  activeRowId: null,
  draft: null,
  tapped: null,
  columnHidden: false,
  setHover: (next) =>
    set((state) => {
      const { hover } = state;
      const same =
        hover.locKey === next.locKey &&
        hover.listingId === next.listingId &&
        hover.source === next.source;
      return same ? state : { hover: next };
    }),
  clearHover: (source) =>
    set((state) => (state.hover.source === source ? { hover: NO_HOVER } : state)),
  setActiveRow: (id) => set({ activeRowId: id }),
  setTapped: (locKey) => set({ tapped: locKey }),
  toggleColumn: () => set((state) => ({ columnHidden: !state.columnHidden })),
  // A marker under the pointer stops being hovered, and a card goes away: clicks now add corners.
  startDraft: () => set({ draft: [], hover: NO_HOVER, tapped: null }),
  addDraftCorner: (corner) =>
    set(({ draft }) =>
      draft && draft.length < MAX_CORNERS ? { draft: [...draft, corner] } : { draft },
    ),
  endDraft: () => set({ draft: null }),
}));

/**
 * Ends the drawing and hands its corners to `use`, when they make a shape. With fewer corners
 * the drawing goes on.
 */
export function finishDraft(use: (zone: Zone) => void) {
  const { draft, endDraft } = useUiStore.getState();
  if (draft && draft.length >= MIN_CORNERS) {
    endDraft();
    use(draft);
  }
}

/** True for a row whose listing, or whose building on the map, is under the pointer. */
export function useIsHovered(listingId: string, locKey: string): boolean {
  return useUiStore(
    ({ hover }) =>
      hover.listingId === listingId || (hover.listingId === null && hover.locKey === locKey),
  );
}

/** True when the row the keyboard was last on is one of `rows`. */
export function useHasActiveRow(rows: readonly { id: string }[]): boolean {
  return useUiStore(
    ({ activeRowId }) => activeRowId !== null && rows.some((row) => row.id === activeRowId),
  );
}
