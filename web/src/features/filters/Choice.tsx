import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const UNSET = 'any';

type Props = {
  /** The name of the filter, for a screen reader. */
  label: string;
  /** What the button shows while nothing is chosen. */
  placeholder: string;
  value: string | null;
  options: readonly { value: string; label: string }[];
  onChange: (value: string | null) => void;
  /** What the first choice of the list, the one that unsets the filter, is called. */
  unset: string;
};

/**
 * A filter with more choices than fit in a line of buttons. While nothing is chosen the button
 * shows the filter's name; the first choice of the list unsets it. Set, it is filled with ink
 * like the other filters (`OPTION`).
 */
export function Choice(props: Props) {
  const { label, placeholder, value, options, onChange, unset } = props;
  const current = options.find((option) => option.value === value);
  return (
    <Select
      value={current?.value ?? UNSET}
      onValueChange={(next) => onChange(next === UNSET ? null : next)}
    >
      <SelectTrigger
        aria-label={label}
        data-active={current ? true : undefined}
        className="flex-1 border-transparent bg-background data-active:bg-primary data-active:text-primary-foreground data-active:hover:bg-foreground-soft data-[size=default]:h-9 data-active:[&_svg]:text-primary-foreground"
      >
        <SelectValue>{current ? current.label : placeholder}</SelectValue>
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        <SelectGroup>
          <SelectItem value={UNSET}>{unset}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
