import { cn } from 'cn';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';

export type Option<T> = {
  value: T;
  label: string;
  /** What a short label is of, for a screen reader: `bedrooms` after `2`. */
  unit?: string;
  /** How many listings there are behind it; null while that is not known. */
  count: number | null;
};

/**
 * The choices of a filter as buttons, each with how many listings it leaves. A chosen one is
 * filled with ink and lets go when it is pressed again; with none chosen the filter is not
 * set. With `stacked` the count goes under a short label. The name of a button is its text, with
 * the words that only a screen reader needs (`2 bedrooms 386 listings`): what is seen can be
 * said to a computer that is driven by voice.
 */
export function Options<T extends string | number>(props: {
  /** The name of the filter. */
  label: string;
  options: readonly Option<T>[];
  chosen: readonly T[];
  onChange: (chosen: T[]) => void;
  stacked?: boolean;
}) {
  const { label, options, chosen, onChange, stacked } = props;
  return (
    <ToggleGroup
      type="multiple"
      spacing={1}
      aria-label={label}
      value={chosen.map(String)}
      onValueChange={(values) =>
        onChange(
          options.map(({ value }) => value).filter((value) => values.includes(String(value))),
        )
      }
      className="w-full"
    >
      {options.map(({ value, label: text, unit, count }) => (
        <ToggleGroupItem
          key={value}
          value={String(value)}
          data-empty={count === 0 || undefined}
          className={cn(
            OPTION,
            'min-w-0 flex-1 shrink',
            stacked && 'h-11 flex-col gap-0 leading-4',
          )}
        >
          {text}
          {unit && <span className="sr-only">{unit}</span>}
          {count !== null && <OptionCount count={count} />}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/**
 * One filter of one choice on the ground of the filters: paper, and ink once it is set. The
 * letter keeps its weight.
 */
export const OPTION =
  'group/option h-9 gap-1.5 rounded-lg bg-background px-2 font-normal tabular-nums hover:bg-muted data-empty:bg-muted/50 data-empty:text-muted-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-foreground-soft data-[state=on]:hover:text-primary-foreground';

/** The listings behind a choice, in the faint ink, or in paper on a chosen one. */
export function OptionCount({ count }: { count: number }) {
  const said = formatInteger(count);
  return (
    <>
      <span className="text-xs text-muted-foreground group-data-[state=on]/option:text-primary-foreground/80">
        {said}
      </span>
      <span className="sr-only">{en.filters.choiceUnit(said)}</span>
    </>
  );
}
