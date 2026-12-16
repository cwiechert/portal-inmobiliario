import { X } from 'lucide-react';
import type { MouseEvent } from 'react';
import { CoverImage } from '@/components/CoverImage';
import { factsLine, priceLine } from '@/components/listingText';
import { Button } from '@/components/ui/button';
import type { ListingRow } from '@/data/schema';
import { letterAt } from '@/domain/compare';
import { focusCount } from '@/features/list/resultsParts';
import { en } from '@/i18n/en';
import { useCompareStore } from '@/state/compareStore';
import { useUrlState } from '@/state/urlState';
import { Letter } from './CompareButton';

/** The height of the bar with its line, for what has to keep clear of it (`h-14`). */
export const COMPARE_TRAY_PX = 56;

/** Gives the focus to the button that opens the comparison, or to the count without one. */
export function focusCompareButton() {
  const button = document.querySelector<HTMLElement>('[data-compare-button]');
  if (button) {
    button.focus({ preventScroll: true });
  } else {
    focusCount();
  }
}

/**
 * The listings picked to be compared, in a bar at the foot of the page while there is any: each
 * with its letter, its price and what it is, a press to open it, and one to take it out. With two
 * of them the comparison can be opened. A phone shows their covers alone, and an open listing
 * ends above the bar (`SidePanel`): that is where a listing is picked there, and let go.
 */
export function CompareTray({
  picked,
  byId,
}: {
  picked: readonly string[];
  byId: ReadonlyMap<string, ListingRow>;
}) {
  const { op, select, openCompare } = useUrlState();
  const { setPicked } = useCompareStore.getState();
  const enough = picked.length > 1;

  const remove = (event: MouseEvent<HTMLButtonElement>, id: string) => {
    // The button goes away with its listing: the focus goes to the one of the next, or of the
    // one before.
    const item = event.currentTarget.closest('li');
    const next = item?.nextElementSibling ?? item?.previousElementSibling;
    const target = next?.querySelector<HTMLElement>('[data-remove]');
    if (target) {
      target.focus({ preventScroll: true });
    } else {
      focusCount();
    }
    setPicked(
      op,
      picked.filter((other) => other !== id),
    );
  };

  return (
    <section
      aria-label={en.compare.tray}
      className="flex h-14 shrink-0 items-center gap-2 border-t bg-background px-4 tabular-nums max-md:gap-1 max-md:px-3 md:low:h-11"
    >
      {/* On a narrow phone four covers scroll: the box has room around them for the outline of
          the focus, and holds the words that only a screen reader gets. */}
      <ul className="flex min-w-0 flex-1 items-center gap-2 max-md:relative max-md:-ml-1 max-md:gap-1 max-md:overflow-x-auto max-md:p-1">
        {picked.map((id, place) => {
          const listing = byId.get(id);
          const letter = letterAt(place);
          return (
            <li
              key={id}
              className="flex min-w-0 max-w-64 items-center rounded-md border max-md:shrink-0 max-md:border-0"
            >
              <button
                type="button"
                onClick={() => select({ id, loc: null })}
                className="relative flex min-w-0 items-center gap-2 rounded-md py-1 pl-1.5 text-left hover:bg-accent max-md:p-0"
              >
                <span className="flex max-md:absolute max-md:top-0.5 max-md:left-0.5">
                  <Letter>{letter}</Letter>
                </span>
                <CoverImage
                  id={listing?.cover_id ?? null}
                  className="h-8 w-11 max-md:size-11 md:max-lg:hidden md:low:hidden"
                />
                <span className="flex min-w-0 flex-col leading-4 max-md:sr-only">
                  <span className="truncate font-semibold tracking-tight">
                    {listing ? priceLine(listing) : id}
                  </span>
                  <span className="truncate text-xs text-muted-foreground low:hidden">
                    {listing ? factsLine(listing) : en.compare.notListed}
                  </span>
                </span>
              </button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                data-remove
                aria-label={en.compare.remove(letter)}
                onClick={(event) => remove(event, id)}
                className="max-md:hidden"
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          );
        })}
      </ul>
      {!enough && (
        <p className="truncate text-xs text-muted-foreground max-md:mr-1 max-md:whitespace-normal">
          {en.compare.pickAnother}
        </p>
      )}
      <Button
        type="button"
        data-compare-button
        aria-disabled={!enough}
        onClick={() => enough && openCompare(picked)}
      >
        {en.compare.open}
      </Button>
      <Button
        type="button"
        variant="ghost"
        aria-label={en.compare.clearLabel}
        onClick={() => {
          focusCount();
          setPicked(op, []);
        }}
        className="font-normal"
      >
        {en.compare.clear}
      </Button>
    </section>
  );
}
