// The small buttons of a row of the list or of the table (its marks, Compare). The row itself is
// what a click opens, so they show, and can be pressed, only where they are looked for.
import type { MouseEvent } from 'react';

/**
 * Hidden until the row (an element with `group`) is pointed at or holds the keyboard focus:
 * the row itself (a row of the table) or something in it (the row button of the list, one of
 * these buttons). The focus a click of the mouse leaves behind does not count, so they go when
 * the pointer does. A pressed one always shows. A button that cannot be seen cannot be pressed
 * either, and the place it keeps is the row's (`leftToRow`): on a touch screen wider than a phone
 * the rows have no hover, and the same buttons are in the panel of the listing.
 */
export const QUIET =
  'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-visible:pointer-events-auto group-focus-visible:opacity-100 group-has-[:focus-visible]:pointer-events-auto group-has-[:focus-visible]:opacity-100 aria-pressed:pointer-events-auto aria-pressed:opacity-100';

/**
 * What the pointer last went down on, and whether it was a mouse. A finger on a screen that
 * also has a mouse makes the row `:hover` as it touches it; the button shows, and the browser
 * sends the click to it though nothing was there to press when the finger came down. A click
 * of a pointer is a button's only when the pointer went down on that button.
 */
let pressedOn: EventTarget | null = null;
let byMouse = false;
if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointerdown',
    (event) => {
      pressedOn = event.target;
      byMouse = event.pointerType === 'mouse';
    },
    { capture: true },
  );
}

/** True for a click made with a mouse: not with a finger, nor with the keyboard. */
export function clickedByMouse(event: MouseEvent): boolean {
  return event.detail > 0 && byMouse;
}

/** The row of an item of the list (an `li` around the row button) or of the table (a `tr`). */
export function rowOf(item: Element | null | undefined): HTMLElement | null {
  const row = item?.matches('[data-row]') ? item : item?.querySelector('[data-row]');
  return row instanceof HTMLElement ? row : null;
}

/**
 * Opens the row, and says so, when a click on one of its buttons was meant for it: the pointer
 * did not go down on that button, which only showed after the touch. A click of the keyboard has
 * no `detail`, and is always the button's.
 */
export function leftToRow(event: MouseEvent<HTMLElement>): boolean {
  const button = event.currentTarget;
  const pressed = pressedOn instanceof Node && button.contains(pressedOn);
  if (event.detail === 0 || pressed) {
    return false;
  }
  rowOf(button.closest('li, tr'))?.click();
  return true;
}
