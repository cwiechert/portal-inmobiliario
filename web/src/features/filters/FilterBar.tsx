import { Search, X } from 'lucide-react';
import { type MouseEvent, useId, useMemo, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { ListingRow } from '@/data/schema';
import {
  AGES,
  applyFilters,
  BATHS,
  BEDS,
  clearGroup,
  countUndated,
  type FilterGroup,
  FURNISHED,
  RANGES,
  type RangeName,
  rangeChange,
  rangeDomain,
  rangeValues,
} from '@/domain/filters';
import { isOutlier } from '@/domain/quality';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';
import { useUrlState } from '@/state/urlState';
import { filterChips } from './labels';
import { RangeFilter } from './RangeFilter';

type Props = {
  /** Every active listing: the sliders and their histograms are measured on them. */
  rows: readonly ListingRow[];
  /** How many listings pass the filters. */
  shown: number;
};

/**
 * The filters, in one line above the map and the results, and under it a chip for each filter
 * that is set. Every filter lives in the URL, so a copied link shows the same listings. On a
 * narrow screen the line scrolls sideways until the phone layout gives the filters their own
 * sheet (milestone 11).
 */
export function FilterBar({ rows, shown }: Props) {
  const { filters, setFilters, clearFilters } = useUrlState();
  const search = useRef<HTMLInputElement>(null);
  const bedsLabel = useId();

  // The ends of the sliders come from the listings that are not outliers, whatever the filters.
  const domains = useMemo(() => {
    const normal = rows.filter((row) => !isOutlier(row));
    const domainOf = (name: RangeName) => rangeDomain(rangeValues(normal, name), RANGES[name].step);
    return { price: domainOf('price'), area: domainOf('area'), ppm2: domainOf('ppm2') };
  }, [rows]);
  const undated = useMemo(() => countUndated(rows, filters), [rows, filters]);
  const chips = filterChips(filters);
  const most = BEDS[BEDS.length - 1];

  const range = (name: RangeName, label: string) => (
    <RangeFilter
      name={name}
      label={label}
      min={filters[RANGES[name].min]}
      max={filters[RANGES[name].max]}
      domain={domains[name]}
      values={() => rangeValues(applyFilters(rows, filters, name), name)}
      onChange={(min, max) => setFilters(rangeChange(name, min, max))}
    />
  );

  // A chip goes away together with its button, so the focus moves first: to the chip next to
  // it, or to the search field when it was the last one.
  const removeChip = (event: MouseEvent<HTMLButtonElement>, group: FilterGroup) => {
    const chip = event.currentTarget.closest('li');
    const neighbour = chip?.nextElementSibling ?? chip?.previousElementSibling;
    (neighbour?.querySelector('button') ?? search.current)?.focus();
    setFilters(clearGroup(group));
  };

  return (
    <search aria-label={en.filters.label} className="shrink-0 border-b">
      <div className="flex items-center gap-2 overflow-x-auto px-4 py-2 md:flex-wrap md:overflow-visible">
        <div className="relative shrink-0">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            ref={search}
            type="search"
            name="q"
            aria-label={en.filters.search}
            placeholder={en.filters.searchPlaceholder}
            autoComplete="off"
            spellCheck={false}
            value={filters.q}
            onChange={(event) => setFilters({ q: event.target.value }, { typing: true })}
            className="h-7 w-48 pr-1.5 pl-7"
          />
        </div>

        {range('price', en.filters.price)}

        <div className="flex shrink-0 items-center gap-1.5">
          <span id={bedsLabel} className="text-xs text-muted-foreground">
            {en.filters.bedsShort}
          </span>
          <ToggleGroup
            type="multiple"
            variant="outline"
            size="sm"
            spacing={0}
            aria-labelledby={bedsLabel}
            value={filters.beds.map(String)}
            onValueChange={(values) =>
              setFilters({ beds: BEDS.filter((count) => values.includes(String(count))) })
            }
          >
            {BEDS.map((count) => (
              <ToggleGroupItem
                key={count}
                value={String(count)}
                aria-label={en.filters.bedsChipLabel(formatInteger(count), count === most)}
                className="px-2 tabular-nums"
              >
                {en.filters.bedsChip(formatInteger(count), count === most)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <Choice
          label={en.filters.baths}
          placeholder={en.filters.baths}
          value={filters.baths === null ? null : String(filters.baths)}
          options={BATHS.map((count) => ({
            value: String(count),
            label: en.filters.bathsOption(formatInteger(count)),
            chosen: en.filters.bathsAtLeast(formatInteger(count)),
          }))}
          onChange={(value) =>
            setFilters({ baths: BATHS.find((count) => String(count) === value) ?? null })
          }
        />

        {range('area', en.filters.area)}
        {range('ppm2', en.filters.ppm2Short)}

        <Choice
          label={en.filters.furnishing}
          placeholder={en.filters.furnishing}
          value={filters.furn}
          options={FURNISHED.map((value) => ({ value, label: en.filters.furnished[value] }))}
          onChange={(value) =>
            setFilters({ furn: FURNISHED.find((option) => option === value) ?? null })
          }
        />

        <Choice
          label={en.filters.listed}
          placeholder={en.filters.listed}
          value={filters.age === null ? null : String(filters.age)}
          options={AGES.map((days) => ({
            value: String(days),
            label: en.filters.listedWithin(formatInteger(days)),
          }))}
          onChange={(value) =>
            setFilters({ age: AGES.find((days) => String(days) === value) ?? null })
          }
          note={undated > 0 ? en.filters.undated(formatInteger(undated)) : null}
        />
      </div>

      {chips.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto px-4 pb-2 md:flex-wrap md:overflow-visible">
          <ul aria-label={en.filters.active} className="flex items-center gap-1.5 md:flex-wrap">
            {chips.map((chip) => (
              <li
                key={chip.group}
                className="flex h-6 shrink-0 items-center rounded-sm border border-input pl-2 text-xs whitespace-nowrap tabular-nums"
              >
                <span className="max-w-64 truncate">{chip.label}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={en.filters.remove(chip.label)}
                  onClick={(event) => removeChip(event, chip.group)}
                  className="text-muted-foreground"
                >
                  <X aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              // The chips and this button are about to go away.
              search.current?.focus();
              clearFilters();
            }}
            className="shrink-0"
          >
            {en.filters.clear}
          </Button>
        </div>
      )}

      {/* The count is on screen as the heading of the results; this says it when it changes. */}
      <p aria-live="polite" className="sr-only">
        {en.filters.matching(formatInteger(shown), formatInteger(rows.length))}
      </p>
    </search>
  );
}

const ANY = 'any';

/**
 * A filter with a short list of choices. While nothing is chosen the button shows the filter's
 * name; the first choice of the list, "Any", unsets it.
 */
function Choice(props: {
  /** The name of the filter, for a screen reader. */
  label: string;
  /** What the button shows while nothing is chosen. */
  placeholder: string;
  value: string | null;
  /** `chosen` is what the button shows for that choice, when the list's own text is too short. */
  options: readonly { value: string; label: string; chosen?: string }[];
  onChange: (value: string | null) => void;
  /** A line under the choices. */
  note?: string | null;
}) {
  const { label, placeholder, value, options, onChange, note } = props;
  const current = options.find((option) => option.value === value);
  const noteId = useId();
  return (
    <Select
      value={current?.value ?? ANY}
      onValueChange={(next) => onChange(next === ANY ? null : next)}
    >
      <SelectTrigger
        size="sm"
        aria-label={label}
        aria-describedby={note ? noteId : undefined}
        data-active={current ? true : undefined}
        className="shrink-0 gap-1 pr-1.5 text-xs"
      >
        <SelectValue>{current ? (current.chosen ?? current.label) : placeholder}</SelectValue>
      </SelectTrigger>
      {/* A screen reader hears only the choices of the open list: the note goes with the button. */}
      {note && (
        <span id={noteId} className="sr-only">
          {note}
        </span>
      )}
      <SelectContent position="popper" align="start">
        <SelectGroup>
          <SelectItem value={ANY}>{en.filters.any}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectGroup>
        {note && (
          <p
            aria-hidden="true"
            className="max-w-56 border-t px-2.5 py-2 text-xs text-muted-foreground"
          >
            {note}
          </p>
        )}
      </SelectContent>
    </Select>
  );
}
