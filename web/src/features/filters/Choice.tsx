import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { en } from '@/i18n/en';

const UNSET = 'any';

type Props = {
  /** The name of the filter, for a screen reader. */
  label: string;
  /** The id of a text on screen that names it instead, where there is one. */
  labelledBy?: string;
  /** What the button shows while nothing is chosen. */
  placeholder: string;
  value: string | null;
  /** `chosen` is what the button shows for that choice, when the list's own text is too short. */
  options: readonly { value: string; label: string; chosen?: string }[];
  onChange: (value: string | null) => void;
  /** What the first choice of the list, the one that unsets the filter, is called. */
  unset?: string;
  className?: string;
};

/**
 * A filter with a short list of choices. While nothing is chosen the button shows the filter's
 * name; the first choice of the list, "Any" unless it is given another name, unsets it.
 */
export function Choice(props: Props) {
  const { label, labelledBy, placeholder, value, options, onChange, className } = props;
  const current = options.find((option) => option.value === value);
  return (
    <Select
      value={current?.value ?? UNSET}
      onValueChange={(next) => onChange(next === UNSET ? null : next)}
    >
      <SelectTrigger
        size="sm"
        aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy}
        data-active={current ? true : undefined}
        className={className ?? 'shrink-0 gap-1 pr-1.5 text-xs [&_svg]:size-3.5'}
      >
        <SelectValue>{current ? (current.chosen ?? current.label) : placeholder}</SelectValue>
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        <SelectGroup>
          <SelectItem value={UNSET}>{props.unset ?? en.filters.any}</SelectItem>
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
