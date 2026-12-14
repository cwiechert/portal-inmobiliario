import { SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { activeGroups } from '@/domain/filters';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';
import { useUrlState } from '@/state/urlState';
import { FilterControls, type FilterData } from './FilterControls';

/**
 * The part of the CloseWatcher API used here. TypeScript's DOM types do not have it yet: only
 * Chromium browsers do.
 */
type CloseWatcherLike = { onclose: (() => void) | null; destroy(): void };

/** `Filters`, or `Filters (3)` with three in use: what the button that shows them says. */
export function FiltersLabel() {
  const inUse = activeGroups(useUrlState().filters).length;
  return (
    <>
      <SlidersHorizontal aria-hidden="true" data-icon="inline-start" />
      {en.sheet.open(inUse === 0 ? null : formatInteger(inUse))}
    </>
  );
}

/**
 * The filters where they have no column of their own: one button that opens them, over the
 * whole screen of a phone, and on a wider window over its left side, so that the results show
 * next to them. They act at once: the button at the bottom says how many listings are left,
 * and closes the sheet.
 */
export function FilterSheet({
  shown,
  ...data
}: FilterData & {
  /** How many listings pass the filters. */
  shown: number;
}) {
  const { filters, clearFilters } = useUrlState();
  const [open, setOpen] = useState(false);
  const inUse = activeGroups(filters).length;

  // The Back button of an Android phone closes the sheet, where the browser can tell the page
  // about it without a history entry (CloseWatcher). Elsewhere Back does what it always does.
  useEffect(() => {
    const Watcher = (window as { CloseWatcher?: new () => CloseWatcherLike }).CloseWatcher;
    if (!open || !Watcher) {
      return;
    }
    const watcher = new Watcher();
    watcher.onclose = () => setOpen(false);
    return () => watcher.destroy();
  }, [open]);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="outline"
          // Where the focus goes when the window has no more room for the column of the filters.
          data-filters-button
          className="border-input tabular-nums"
        >
          <FiltersLabel />
        </Button>
      </SheetTrigger>
      <SheetContent
        aria-describedby={undefined}
        // A message ("Undo", "Retry") lies over the sheet: its button is not a way out of it.
        onInteractOutside={(event) => {
          if (event.target instanceof Element && event.target.closest('[data-sonner-toaster]')) {
            event.preventDefault();
          }
        }}
        className="bg-secondary"
      >
        <div className="flex h-14 shrink-0 items-center justify-between pr-1.5 pl-4">
          <SheetTitle>{en.sheet.title}</SheetTitle>
          <SheetClose asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={en.shell.close}>
              <X aria-hidden="true" />
            </Button>
          </SheetClose>
        </div>
        {/* It exists only while the sheet is open, so nothing is counted for a closed sheet. */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6">
          <FilterControls {...data} inSheet />
        </div>
        <div className="flex shrink-0 gap-2 border-t bg-background p-3">
          <Button
            type="button"
            variant="outline"
            aria-disabled={inUse === 0}
            onClick={() => inUse > 0 && clearFilters()}
            className="font-normal"
          >
            {en.filters.clear}
          </Button>
          <SheetClose asChild>
            <Button type="button" className="min-w-0 flex-1 tabular-nums">
              {data.ready ? en.sheet.show(formatInteger(shown)) : en.sheet.showUncounted}
            </Button>
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}
