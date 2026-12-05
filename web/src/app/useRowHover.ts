// Hover on a row of the list. The row tells the store, and the map marks the building.
import type { FocusEvent, PointerEvent } from 'react';
import { useUiStore } from '@/state/uiStore';

// Where the pointer last was. After a scroll the browser reports the pointer again at the same
// place, now over another row; only a pointer that really moved counts.
let lastPointer: { x: number; y: number } | null = null;

/** Forgets the hovered row, whichever it is. For when the list is hidden. */
export function clearRowHover() {
  useUiStore.getState().clearHover('list');
}

/**
 * Forgets the hover of one row and leaves alone a hover that another row has set since. A row
 * that scrolls away from under the pointer is told so late, after the keyboard may have moved on.
 */
export function clearRowHoverOf(listingId: string) {
  if (useUiStore.getState().hover.listingId === listingId) {
    clearRowHover();
  }
}

/**
 * Event handlers for a row. When the list scrolls under a still pointer, the rows passing below
 * it are not hovered one after another. Keyboard focus counts as hover, so the arrow keys show
 * on the map where each listing is.
 */
export function useRowHover(listingId: string, locKey: string) {
  const hover = () => useUiStore.getState().setHover({ locKey, listingId, source: 'list' });
  const leave = () => clearRowHoverOf(listingId);
  return {
    onPointerMove(event: PointerEvent) {
      if (event.pointerType !== 'mouse') {
        return; // a finger has no hover
      }
      const moved = lastPointer?.x !== event.clientX || lastPointer?.y !== event.clientY;
      lastPointer = { x: event.clientX, y: event.clientY };
      if (moved) {
        hover();
      }
    },
    onPointerLeave(event: PointerEvent) {
      // A row that scrolls away reports the place the pointer is still at, and that place stays
      // remembered. A pointer that left by moving starts afresh: the next report counts as a
      // move, in the row below or back at the very same spot.
      if (lastPointer?.x !== event.clientX || lastPointer?.y !== event.clientY) {
        lastPointer = null;
      }
      leave();
    },
    onFocus(event: FocusEvent) {
      if (event.target.matches(':focus-visible')) {
        hover();
      }
    },
    onBlur: leave,
  };
}
