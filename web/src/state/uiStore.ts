// State that changes many times a second or matters only on screen: what the pointer is on and
// which row the keyboard is on. Nothing here is saved; what must survive a reload is in the URL
// (state/urlState.ts).
import { create } from 'zustand';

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
  setHover: (next: Hover) => void;
  /** Clears the hover only if `source` set it, so the map never clears a row's hover. */
  clearHover: (source: HoverSource) => void;
  setActiveRow: (id: string | null) => void;
};

export const useUiStore = create<UiState>()((set) => ({
  hover: NO_HOVER,
  activeRowId: null,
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
}));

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
