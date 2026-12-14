import { cn } from 'cn';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';

export type Option<T> = {
  value: T;
  label: string;
  /** What a screen reader says for a choice whose text is short: `2 bedrooms`. */
  name?: string;
  /** How many listings there are behind it; null while that is not known. */
  count: number | null;
};

/**
 * The choices of a filter as buttons, each with how many listings it leaves. A chosen one is
 * filled with ink and lets go when it is pressed again; with none chosen the filter is not
 * set. With `stacked` the count goes under a short label.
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
      {options.map(({ value, label: text, name = text, count }) => (
        <ToggleGroupItem
          key={value}
          value={String(value)}
          aria-label={count === null ? name : en.filters.choice(name, formatInteger(count))}
          data-empty={count === 0 || undefined}
          className={cn(
            OPTION,
            'min-w-0 flex-1 shrink',
            stacked && 'h-11 flex-col gap-0 leading-4',
          )}
        >
          {text}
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
  return (
    <span className="text-xs text-muted-foreground group-data-[state=on]/option:text-primary-foreground/80">
      {formatInteger(count)}
    </span>
  );
}
