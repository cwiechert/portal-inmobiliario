import { cn } from 'cn';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

type Props<T extends string> = {
  /** What is chosen between, for a screen reader. */
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  /** `filled`: buttons in a tray, the chosen one in ink. `tabs`: words, underlined. */
  look: 'filled' | 'tabs';
  /** `small`: inside a line of text (`filled`), or over a list and not in the header (`tabs`). */
  size?: 'small';
  className?: string;
};

/** A word with a line under it while it is the chosen one. */
const TAB =
  'rounded-none border-y-2 border-transparent px-0.5 text-foreground-soft hover:bg-transparent data-[state=on]:border-t-transparent data-[state=on]:border-b-foreground data-[state=on]:bg-transparent data-[state=on]:text-foreground';

const ITEM = {
  filled: {
    normal:
      'h-8 flex-1 rounded-md px-3.5 text-foreground-soft hover:bg-background/60 data-[state=on]:hover:bg-primary data-[state=on]:hover:text-primary-foreground max-md:h-11',
    small:
      'h-5 min-w-0 rounded-[4px] px-1.5 text-xs font-normal text-foreground-soft hover:bg-background/60 data-[state=on]:hover:bg-primary data-[state=on]:hover:text-primary-foreground max-md:h-11 max-md:min-w-11',
  },
  tabs: {
    normal: `h-14 max-md:h-14 ${TAB}`,
    small: `h-9 ${TAB}`,
  },
} as const;

/**
 * One of a few that are always there to choose from: the mode, the view. One of them is
 * always chosen, so a click on it changes nothing.
 */
export function Segmented<T extends string>(props: Props<T>) {
  const { label, value, options, onChange, look, size, className } = props;
  return (
    <ToggleGroup
      type="single"
      spacing={look === 'filled' ? 0.5 : 4}
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        // The library reports a click on the chosen one as none chosen.
        const option = options.find((one) => one.value === next);
        if (option && option.value !== value) {
          onChange(option.value);
        }
      }}
      className={cn(
        look === 'filled' && 'rounded-lg bg-muted p-0.5',
        size === 'small' && 'rounded-md',
        className,
      )}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          className={ITEM[look][size ?? 'normal']}
        >
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
