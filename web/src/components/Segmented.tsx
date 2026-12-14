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
  className?: string;
};

const ITEM = {
  filled:
    'h-8 flex-1 rounded-md px-3.5 text-foreground-soft hover:bg-background/60 data-[state=on]:hover:bg-primary data-[state=on]:hover:text-primary-foreground max-md:h-11',
  tabs: 'h-14 rounded-none border-y-2 border-transparent px-0.5 max-md:h-14 text-foreground-soft hover:bg-transparent data-[state=on]:border-t-transparent data-[state=on]:border-b-foreground data-[state=on]:bg-transparent data-[state=on]:text-foreground',
} as const;

/**
 * One of a few that are always there to choose from: the mode, the view. One of them is
 * always chosen, so a click on it changes nothing.
 */
export function Segmented<T extends string>(props: Props<T>) {
  const { label, value, options, onChange, look, className } = props;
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
      className={cn(look === 'filled' && 'rounded-lg bg-muted p-0.5', className)}
    >
      {options.map((option) => (
        <ToggleGroupItem key={option.value} value={option.value} className={ITEM[look]}>
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
