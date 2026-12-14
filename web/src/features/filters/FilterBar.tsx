import { Search, X } from 'lucide-react';
import { type MouseEvent, useId, useMemo, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Toggle } from '@/components/ui/toggle';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { ListingRow } from '@/data/schema';
import {
  applyFilters,
  BATHS,
  BEDS,
  clearGroup,
  countUndated,
  type FilterGroup,
  FURNISHED,
  NEW_DAYS,
  RANGES,
  type RangeName,
  rangeChange,
  rangeDomains,
  rangeValues,
  TYPES,
} from '@/domain/filters';
import { type Marks, MINE } from '@/domain/marks';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';
import { useUrlState } from '@/state/urlState';
import { Choice } from './Choice';
import { filterChips, RANGE_NAME } from './labels';
import { RangeFilter } from './RangeFilter';

type Props = {
  /**
   * Every loaded listing: the sliders are measured on the listed ones, and their histograms
   * on the ones the other filters keep.
   */
  rows: readonly ListingRow[];
  /** What the user made of them: the view of the marks is one of the filters. */
  marks: Marks;
  /** How many listings the view of the marks is about. */
  total: number;
  /** How many of them pass the filters. */
  shown: number;
  /** Said in the place of that count: the listings are loading, or the view is empty. */
  notice: string | null;
};

/**
 * The filters, in one line above the map and the results, and under it a chip for each filter
 * that is set. Every filter lives in the URL, so a copied link shows the same listings. The phone
 * layout shows the same filters in a sheet of their own (`FilterSheet`).
 * Every control has the same weight of letter (`font-normal`), set or not: one that is set is
 * told by its colour.
 */
export function FilterBar({ rows, marks, total, shown, notice }: Props) {
  const { op, filters, setFilters, clearFilters } = useUrlState();
  const search = useRef<HTMLInputElement>(null);
  const bedsLabel = useId();

  const domains = useMemo(() => rangeDomains(rows, op), [rows, op]);
  const undated = useMemo(() => countUndated(rows, filters, marks), [rows, filters, marks]);
  const chips = filterChips(filters);
  const most = BEDS[BEDS.length - 1];

  const range = (name: RangeName, label: string, note: string | null = null) => (
    <RangeFilter
      name={name}
      label={label}
      title={name === 'price' ? en.filters.priceTitle[op] : RANGE_NAME[name]}
      min={filters[RANGES[name].min]}
      max={filters[RANGES[name].max]}
      domain={domains[name]}
      values={() => rangeValues(applyFilters(rows, filters, marks, name), name)}
      onChange={(min, max) => setFilters(rangeChange(name, min, max))}
      note={note}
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
      <div className="flex flex-wrap items-center gap-2 px-4 py-2">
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

        <Choice
          label={en.filters.type}
          placeholder={en.filters.type}
          value={filters.type}
          options={TYPES.map((value) => ({ value, label: en.filters.types[value] }))}
          onChange={(value) =>
            setFilters({ type: TYPES.find((option) => option === value) ?? null })
          }
        />

        {range('price', en.filters.price, op === 'rent' ? en.filters.priceNote : null)}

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
                className="px-2 font-normal tabular-nums"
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
        {range('ppm2', en.filters.ppm2Short, op === 'rent' ? en.filters.ppm2Note : null)}

        {/* The portal does not say whether a home for sale is furnished. */}
        {op === 'rent' && (
          <Choice
            label={en.filters.furnishing}
            placeholder={en.filters.furnishing}
            value={filters.furn}
            options={FURNISHED.map((value) => ({ value, label: en.filters.furnished[value] }))}
            onChange={(value) =>
              setFilters({ furn: FURNISHED.find((option) => option === value) ?? null })
            }
          />
        )}

        {range(
          'days',
          en.filters.days,
          undated > 0 ? en.filters.undated(formatInteger(undated)) : null,
        )}

        {/* The title is what a screen reader says after the name, too. */}
        <Toggle
          variant="outline"
          size="sm"
          pressed={filters.fresh}
          onPressedChange={(fresh) => setFilters({ fresh })}
          title={en.filters.freshHint(formatInteger(NEW_DAYS))}
          className="shrink-0 font-normal"
        >
          {en.filters.fresh}
        </Toggle>

        <Choice
          label={en.filters.mine.label}
          placeholder={en.filters.mine.label}
          unset={en.filters.mine.none}
          value={filters.mine}
          options={MINE.map((value) => ({ value, label: en.filters.mine[value] }))}
          onChange={(value) =>
            setFilters({ mine: MINE.find((option) => option === value) ?? null })
          }
        />
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-2">
          <ul aria-label={en.filters.active} className="flex flex-wrap items-center gap-1.5">
            {chips.map((chip) => (
              <li
                key={chip.group}
                className="flex h-6 shrink-0 items-center rounded-sm border border-primary/30 bg-primary-wash pl-2 text-xs whitespace-nowrap text-primary tabular-nums"
              >
                <span className="max-w-64 truncate">{chip.label}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={en.filters.remove(chip.label)}
                  onClick={(event) => removeChip(event, chip.group)}
                  className="text-primary/70 hover:bg-primary/10 hover:text-primary"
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
            className="shrink-0 font-normal"
          >
            {en.filters.clear}
          </Button>
        </div>
      )}

      {/* The count is on screen as the heading of the results; this says it when it changes. */}
      <p aria-live="polite" className="sr-only">
        {notice ?? en.filters.matching(formatInteger(shown), formatInteger(total))}
      </p>
    </search>
  );
}
