// Arrow keys for a list of rows (the results, the listings of a building). Each row is a button
// with `data-row="<listing id>"` inside a container with `data-rows`. One row is in the Tab order
// at a time; Up, Down, Home, End, PageUp and PageDown move focus between rows, and Enter or
// Space act on the focused row as on any button.
import type { KeyboardEvent } from 'react';

/** The row to move to, or null when the key is not one of ours or there is nowhere to go. */
export function nextRowIndex(
  key: string,
  index: number,
  count: number,
  pageStep: number,
): number | null {
  if (count === 0) {
    return null;
  }
  const last = count - 1;
  const moves: Record<string, number> = {
    ArrowDown: index + 1,
    ArrowUp: index - 1,
    PageDown: index + pageStep,
    PageUp: index - pageStep,
    Home: 0,
    End: last,
  };
  const target = moves[key];
  if (target === undefined) {
    return null;
  }
  const next = Math.min(Math.max(target, 0), last);
  return next === index ? null : next;
}

export function rowSelector(id: string): string {
  return `[data-row="${CSS.escape(id)}"]`;
}

/** The `onKeyDown` of every row button. */
export function handleRowKeyDown(event: KeyboardEvent<HTMLElement>) {
  const row = event.currentTarget;
  const container = row.closest<HTMLElement>('[data-rows]');
  if (!container) {
    return;
  }
  const rows = [...container.querySelectorAll<HTMLElement>('[data-row]')];
  // A page is the rows that fit on screen, less one so the eye keeps a row of context.
  const visible = Math.min(container.clientHeight, window.innerHeight);
  const fits = Math.floor(visible / Math.max(row.offsetHeight, 1));
  const next = nextRowIndex(event.key, rows.indexOf(row), rows.length, Math.max(fits - 1, 1));
  if (next === null) {
    return;
  }
  event.preventDefault();
  rows[next]?.focus();
}
