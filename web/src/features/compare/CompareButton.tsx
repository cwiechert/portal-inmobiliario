import { cn } from 'cn';
import { Scale } from 'lucide-react';
import type { MouseEvent } from 'react';
import { toast } from 'sonner';
import { leftToRow, QUIET } from '@/app/rowButtons';
import { Button } from '@/components/ui/button';
import type { ListingRow } from '@/data/schema';
import { letterOf, MOST_COMPARED } from '@/domain/compare';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';
import { useCompareStore } from '@/state/compareStore';

/** One message about the room there is, however often it is asked for. */
const FULL = 'compare-full';

/** The letter of a compared listing, as on its marker of the map. */
export function Letter({ children }: { children: string }) {
  return (
    <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
      {children}
    </span>
  );
}

/** In a row of the phone's list, which has no buttons: the letter of a picked listing. */
export function PickedLetter({ listing }: { listing: Pick<ListingRow, 'id' | 'operation'> }) {
  const letter = useCompareStore((state) => letterOf(state.picked[listing.operation], listing.id));
  if (letter === null) {
    return null;
  }
  return (
    <span className="absolute top-3 left-4.5 z-1">
      <Letter>{letter}</Letter>
      <span className="sr-only">{en.compare.pickedAs}</span>
    </span>
  );
}

/**
 * Picks a listing to compare it with others, or lets go of it. While it is picked the button
 * stays pressed and shows its letter.
 * `icon`: a small button for a row of the list or of the table, like the two of the marks.
 * `labelled`: with its name, for the panel of a listing.
 */
export function CompareButton(props: {
  listing: Pick<ListingRow, 'id' | 'operation'>;
  look: 'icon' | 'labelled';
  /** For `icon`: whether Tab reaches it, which it does on the one row that is in its order. */
  tabStop?: boolean;
  className?: string;
}) {
  const { look, tabStop = true, className } = props;
  const { id, operation } = props.listing;
  const letter = useCompareStore((state) => letterOf(state.picked[operation], id));

  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    // In the table the row itself opens on a click.
    event.stopPropagation();
    if (look === 'icon' && leftToRow(event)) {
      return;
    }
    if (!useCompareStore.getState().toggle(operation, id)) {
      toast(en.compare.full(formatInteger(MOST_COMPARED)), { id: FULL });
    }
  };

  const pressed =
    'aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-foreground-soft aria-pressed:hover:text-primary-foreground';
  if (look === 'labelled') {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-pressed={letter !== null}
        onClick={toggle}
        className={cn('aria-pressed:border-primary', pressed, className)}
      >
        {letter === null ? (
          <Scale aria-hidden="true" data-icon="inline-start" />
        ) : (
          <span aria-hidden="true" data-icon="inline-start" className="w-3.5 font-bold">
            {letter}
          </span>
        )}
        {en.compare.add}
      </Button>
    );
  }
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={en.compare.add}
      aria-pressed={letter !== null}
      tabIndex={tabStop ? 0 : -1}
      onClick={toggle}
      className={cn(
        QUIET,
        'text-muted-foreground hover:bg-background hover:text-foreground aria-pressed:font-bold [&_svg]:size-3.5',
        pressed,
        className,
      )}
    >
      {letter ?? <Scale aria-hidden="true" />}
    </Button>
  );
}
