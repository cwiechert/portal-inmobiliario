import { cn } from 'cn';
import { EyeOff, NotebookPen, Star } from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import type { UserStatus } from '@/data/schema';
import { hasNote } from '@/domain/marks';
import { focusCount } from '@/features/list/resultsParts';
import { en } from '@/i18n/en';
import { useMark, useMarks } from './MarksProvider';

type Props = {
  /** The listing. */
  id: string;
  /**
   * `icons`: two small buttons for a row of the list or of the table. They show while the
   * pointer or the keyboard is on the row, and a pressed one always does. `labelled`: the two
   * with their names, for the panel of a listing.
   */
  look: 'icons' | 'labelled';
  /** For `icons`: whether Tab reaches them, which it does on the one row that is in its order. */
  tabStop?: boolean;
  className?: string;
};

/**
 * Hidden until the row (an element with `group`) is pointed at or holds the keyboard focus:
 * the row itself (a row of the table) or something in it (the row button of the list, one of
 * these two). The focus a click of the mouse leaves behind does not count, so they go when the
 * pointer does. A button that cannot be seen cannot be pressed either, and the place it keeps
 * is the row's (`pressedOn`, and the span around the two): on a touch screen wider than a phone
 * the rows have no hover, and the same two buttons are in the panel of the listing.
 */
const QUIET =
  'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-visible:pointer-events-auto group-focus-visible:opacity-100 group-has-[:focus-visible]:pointer-events-auto group-has-[:focus-visible]:opacity-100 aria-pressed:pointer-events-auto aria-pressed:opacity-100';

/**
 * What the pointer last went down on, and whether it was a mouse. A finger on a screen that
 * also has a mouse makes the row `:hover` as it touches it; the button shows, and the browser
 * sends the click to it though nothing was there to press when the finger came down. A click
 * of a pointer is a button's only when the pointer went down on that button.
 */
let pressedOn: EventTarget | null = null;
let pressedByMouse = false;
if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointerdown',
    (event) => {
      pressedOn = event.target;
      pressedByMouse = event.pointerType === 'mouse';
    },
    { capture: true },
  );
}

/** The row of an item of the list (an `li` around the row button) or of the table (a `tr`). */
function rowOf(item: Element | null | undefined): HTMLElement | null {
  const row = item?.matches('[data-row]') ? item : item?.querySelector('[data-row]');
  return row instanceof HTMLElement ? row : null;
}

/**
 * The row leaves the list, and the button that was pressed with it: the keyboard goes to the
 * row after it, or to the one before. When it was the only row, to the count of the results,
 * or in the list of a building, which has none, to its panel (a section that takes the focus).
 */
function focusNeighbourRow(button: HTMLElement) {
  if (document.activeElement !== button) {
    return;
  }
  const item = button.closest('li, tr');
  const target =
    rowOf(item?.nextElementSibling) ??
    rowOf(item?.previousElementSibling) ??
    button.closest<HTMLElement>('section[tabindex]');
  if (target) {
    target.focus({ preventScroll: true });
  } else {
    focusCount();
  }
}

/**
 * The row leaves a list that is scrolled to its end, or nearly. The box would have less to
 * scroll, so every row in sight would come down, and the mouse that pressed would rest on the
 * row above for its next press. The room the row took stays at the end of the box instead, and
 * the rows after it come up under the pointer as they do anywhere else in a list. It is given
 * back when the mouse next moves over another part of the page, where the rows can move with
 * nothing to press by mistake (the way a strip of tabs keeps their widths while tabs are
 * closed).
 *
 * Not on a page that is filled again from the next one (`data-refilled`): its box stays as
 * long as it was, and room kept there would add up, a row for every press, as the list is
 * scrolled into it.
 */
function keepRowsInPlace(button: HTMLElement) {
  const item = button.closest<HTMLElement>('li, tr');
  const box = button.closest<HTMLElement>('[data-rows]');
  if (!item || !box || box.hasAttribute('data-refilled')) {
    return;
  }
  // What the box needs at its end to stay scrolled as it is, once the row is gone. A box that
  // is not scrolled stays where it is anyway.
  const leftToScroll = box.scrollHeight - box.clientHeight - box.scrollTop;
  const room = box.scrollTop > 0 ? Math.ceil(item.offsetHeight - leftToScroll) : 0;
  if (room <= 0) {
    return;
  }
  const kept = Number.parseFloat(box.style.paddingBottom) || 0;
  box.style.paddingBottom = `${kept + room}px`;
  if (kept > 0) {
    // Room of an earlier press is there still, and waits for the mouse to leave.
    return;
  }
  const giveBack = (event: PointerEvent) => {
    if (!(event.target instanceof Node && box.contains(event.target))) {
      box.style.paddingBottom = '';
      document.removeEventListener('pointermove', giveBack);
    }
  };
  document.addEventListener('pointermove', giveBack);
}

/**
 * Favourite and Discard for one listing. Each is a button that stays pressed while it holds;
 * pressing one releases the other, and pressing it again releases it.
 */
export function MarkButtons({ id, look, tabStop = true, className }: Props) {
  const { setStatus } = useMarks();
  const status = useMark(id)?.status ?? null;

  const toggle = (event: MouseEvent<HTMLButtonElement>, wanted: UserStatus) => {
    // In the table the row itself opens on a click.
    event.stopPropagation();
    const button = event.currentTarget;
    // A click of the keyboard has no `detail`. One of a pointer that did not go down on this
    // button found it only after the touch made it show: it is the row's, which opens.
    const pressed = pressedOn instanceof Node && button.contains(pressedOn);
    if (look === 'icons' && event.detail > 0 && !pressed) {
      rowOf(button.closest('li, tr'))?.click();
      return;
    }
    const leaves = setStatus(id, status === wanted ? null : wanted);
    if (leaves && look === 'icons') {
      // The mouse stays where it pressed, for the row that takes the place of this one.
      if (event.detail > 0 && pressedByMouse) {
        keepRowsInPlace(button);
      }
      focusNeighbourRow(button);
    }
  };

  // A favourite's star is filled, so it differs from the other by more than its colour.
  const filled = cn(status === 'favorite' && 'fill-current');

  if (look === 'labelled') {
    const pressed =
      'aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-foreground-soft aria-pressed:hover:text-primary-foreground';
    return (
      <div className={cn('flex items-center gap-2', className)}>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-pressed={status === 'favorite'}
          onClick={(event) => toggle(event, 'favorite')}
          className={pressed}
        >
          <Star aria-hidden="true" data-icon="inline-start" className={filled} />
          {en.marks.favourite}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-pressed={status === 'discarded'}
          onClick={(event) => toggle(event, 'discarded')}
          className={pressed}
        >
          <EyeOff aria-hidden="true" data-icon="inline-start" />
          {en.marks.discard}
        </Button>
      </div>
    );
  }

  const icon = cn(
    QUIET,
    'text-muted-foreground hover:bg-background hover:text-foreground [&_svg]:size-3.5',
  );
  return (
    // The span takes no pointer itself: where its buttons do not show, a tap is the row's.
    <span className={cn('pointer-events-none flex items-center gap-0.5', className)}>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={en.marks.favourite}
        aria-pressed={status === 'favorite'}
        tabIndex={tabStop ? 0 : -1}
        onClick={(event) => toggle(event, 'favorite')}
        className={cn(icon, 'aria-pressed:text-primary')}
      >
        <Star aria-hidden="true" className={filled} />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={en.marks.discard}
        aria-pressed={status === 'discarded'}
        tabIndex={tabStop ? 0 : -1}
        onClick={(event) => toggle(event, 'discarded')}
        className={cn(icon, 'aria-pressed:text-foreground')}
      >
        <EyeOff aria-hidden="true" />
      </Button>
    </span>
  );
}

function Sign({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="inline-flex">
      {children}
      <span className="sr-only">{label}</span>
    </span>
  );
}

/**
 * What the user made of a listing, as small signs: for a row without buttons (the phone's
 * list), a popup of the map and the card of a tapped marker. With `only="note"`, the sign of
 * the note alone, next to buttons that already say the rest.
 */
export function MarkSigns({ id, only }: { id: string; only?: 'note' }) {
  const mark = useMark(id);
  const favourite = only === undefined && mark?.status === 'favorite';
  const discarded = only === undefined && mark?.status === 'discarded';
  const noted = hasNote(mark);
  if (!favourite && !discarded && !noted) {
    return null;
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 align-middle [&_svg]:size-3">
      {favourite && (
        <Sign label={en.marks.isFavourite}>
          <Star aria-hidden="true" className="fill-current text-primary" />
        </Sign>
      )}
      {discarded && (
        <Sign label={en.marks.isDiscarded}>
          <EyeOff aria-hidden="true" className="text-foreground-soft" />
        </Sign>
      )}
      {noted && (
        <Sign label={en.marks.hasNote}>
          <NotebookPen aria-hidden="true" className="text-foreground-soft" />
        </Sign>
      )}
    </span>
  );
}
