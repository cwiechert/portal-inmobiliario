import { SlidersHorizontal, X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Toggle } from '@/components/ui/toggle';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { ListingRow } from '@/data/schema';
import {
  activeGroups,
  applyFilters,
  BATHS,
  BEDS,
  countUndated,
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
import { RANGE_NAME } from './labels';
import { RangeEditor, rangeBars } from './RangeFilter';

type Props = {
  /**
   * Every loaded listing: the sliders are measured on the listed ones, and their bars on the
   * ones the other filters keep.
   */
  rows: readonly ListingRow[];
  /** What the user made of them: the view of the marks is one of the filters. */
  marks: Marks;
  /** How many listings the view of the marks is about. */
  total: number;
  /** How many of them pass the filters; null while the listings are not there. */
  shown: number | null;
  /** Said in the place of that count: the listings are loading, or the view is empty. */
  notice: string | null;
};

/**
 * The part of the CloseWatcher API used here. TypeScript's DOM types do not have it yet: only
 * Chromium browsers do.
 */
type CloseWatcherLike = { onclose: (() => void) | null; destroy(): void };

/**
 * The filters of the phone layout: one button that opens them as a sheet over the whole screen.
 * They are the filters of the bar (`FilterBar`), each with room for a finger, and they act at
 * once, like there: the button at the bottom says how many listings are left and closes the
 * sheet. The name of a filter is in semibold and its choices are not, chosen or not.
 */
export function FilterSheet({ rows, marks, total, shown, notice }: Props) {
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
          data-active={inUse > 0 || undefined}
          className="border-input tabular-nums data-active:border-primary data-active:bg-primary-wash data-active:text-primary data-active:hover:bg-primary/15"
        >
          <SlidersHorizontal aria-hidden="true" data-icon="inline-start" />
          {en.sheet.open(inUse === 0 ? null : formatInteger(inUse))}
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
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b pr-1.5 pl-4">
          <SheetTitle>{en.sheet.title}</SheetTitle>
          <SheetClose asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={en.shell.close}>
              <X aria-hidden="true" />
            </Button>
          </SheetClose>
        </div>
        {/* It exists only while the sheet is open, so nothing is counted for a closed sheet. */}
        <Controls rows={rows} marks={marks} />
        <div className="flex shrink-0 gap-2 border-t p-3">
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
              {shown === null ? en.sheet.showUncounted : en.sheet.show(formatInteger(shown))}
            </Button>
          </SheetClose>
        </div>
      </SheetContent>
      {/* Next to the button, not in the sheet: the count also changes while the sheet is
          closed (a zone, the outliers), and the bar of a wide screen, which says it there, is
          not on a phone. An open sheet leaves a live region outside it within hearing. */}
      <p aria-live="polite" className="sr-only">
        {notice ?? en.filters.matching(formatInteger(shown ?? 0), formatInteger(total))}
      </p>
    </Sheet>
  );
}

function Controls({ rows, marks }: { rows: readonly ListingRow[]; marks: Marks }) {
  const { op, filters, setFilters } = useUrlState();
  const searchId = useId();
  const bedsLabel = useId();
  const mineLabel = useId();
  const domains = useMemo(() => rangeDomains(rows, op), [rows, op]);
  // The bars follow the other filters, which change right here while the sheet is open.
  const bars = useMemo(() => {
    const barsOf = (name: RangeName) =>
      rangeBars(rangeValues(applyFilters(rows, filters, marks, name), name), domains[name]);
    return {
      price: barsOf('price'),
      area: barsOf('area'),
      ppm2: barsOf('ppm2'),
      days: barsOf('days'),
    };
  }, [rows, filters, marks, domains]);
  const undated = useMemo(() => countUndated(rows, filters, marks), [rows, filters, marks]);
  const most = BEDS[BEDS.length - 1];

  const range = (name: RangeName, note: string | null = null) => (
    <Part>
      <RangeEditor
        name={name}
        title={name === 'price' ? en.filters.priceTitle[op] : RANGE_NAME[name]}
        min={filters[RANGES[name].min]}
        max={filters[RANGES[name].max]}
        domain={domains[name]}
        bars={bars[name]}
        onChange={(min, max) => setFilters(rangeChange(name, min, max))}
        note={note}
      />
    </Part>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
      <Part>
        <label htmlFor={searchId} className="font-semibold tracking-tight">
          {en.sheet.search}
        </label>
        <Input
          id={searchId}
          type="search"
          name="q"
          placeholder={en.filters.searchPlaceholder}
          autoComplete="off"
          spellCheck={false}
          value={filters.q}
          onChange={(event) => setFilters({ q: event.target.value }, { typing: true })}
        />
      </Part>

      <Part>
        <OneOf
          label={en.filters.type}
          value={filters.type}
          options={TYPES.map((value) => ({ value, label: en.filters.types[value] }))}
          onChange={(value) =>
            setFilters({ type: TYPES.find((option) => option === value) ?? null })
          }
        />
      </Part>

      {range('price', op === 'rent' ? en.filters.priceNote : null)}

      <Part>
        <p id={bedsLabel} className="font-semibold tracking-tight">
          {en.sheet.bedrooms}
        </p>
        <ToggleGroup
          type="multiple"
          variant="outline"
          spacing={0}
          aria-labelledby={bedsLabel}
          value={filters.beds.map(String)}
          onValueChange={(values) =>
            setFilters({ beds: BEDS.filter((count) => values.includes(String(count))) })
          }
          className="w-full"
        >
          {BEDS.map((count) => (
            <ToggleGroupItem
              key={count}
              value={String(count)}
              aria-label={en.filters.bedsChipLabel(formatInteger(count), count === most)}
              className="flex-1 font-normal tabular-nums"
            >
              {en.filters.bedsChip(formatInteger(count), count === most)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Part>

      <Part>
        <OneOf
          label={en.sheet.bathrooms}
          value={filters.baths === null ? null : String(filters.baths)}
          options={BATHS.map((count) => ({
            value: String(count),
            label: en.filters.bathsOption(formatInteger(count)),
            name: en.filters.bathsAtLeast(formatInteger(count)),
          }))}
          onChange={(value) =>
            setFilters({ baths: BATHS.find((count) => String(count) === value) ?? null })
          }
        />
      </Part>

      {range('area')}
      {range('ppm2', op === 'rent' ? en.filters.ppm2Note : null)}

      {/* The portal does not say whether a home for sale is furnished. */}
      {op === 'rent' && (
        <Part>
          <OneOf
            label={en.filters.furnishing}
            value={filters.furn}
            options={FURNISHED.map((value) => ({ value, label: en.filters.furnished[value] }))}
            onChange={(value) =>
              setFilters({ furn: FURNISHED.find((option) => option === value) ?? null })
            }
          />
        </Part>
      )}

      {range('days', undated > 0 ? en.filters.undated(formatInteger(undated)) : null)}

      <Part>
        <p className="font-semibold tracking-tight">{en.sheet.fresh}</p>
        <Toggle
          variant="outline"
          pressed={filters.fresh}
          onPressedChange={(fresh) => setFilters({ fresh })}
          className="self-start font-normal"
        >
          {en.sheet.onlyFresh}
        </Toggle>
        <p className="text-xs text-muted-foreground">
          {en.filters.freshHint(formatInteger(NEW_DAYS))}
        </p>
      </Part>

      {/* Five choices do not fit in a line of buttons: a list, as on a wide screen. */}
      <Part>
        <p id={mineLabel} className="font-semibold tracking-tight">
          {en.filters.mine.label}
        </p>
        <Choice
          label={en.filters.mine.label}
          labelledBy={mineLabel}
          placeholder={en.filters.mine.none}
          unset={en.filters.mine.none}
          value={filters.mine}
          options={MINE.map((value) => ({ value, label: en.filters.mine[value] }))}
          onChange={(value) =>
            setFilters({ mine: MINE.find((option) => option === value) ?? null })
          }
          className="w-full"
        />
      </Part>

      <Part>
        <p className="font-semibold tracking-tight">{en.sheet.outliers}</p>
        <Toggle
          variant="outline"
          pressed={filters.outl}
          onPressedChange={(outl) => setFilters({ outl })}
          className="self-start font-normal"
        >
          {en.results.showOutliersLabel}
        </Toggle>
        <p className="text-xs text-muted-foreground">{en.sheet.outliersHint}</p>
      </Part>

      {/* A zone is drawn on the map; here it can only be taken away. */}
      {filters.zone !== null && (
        <Part>
          <p className="font-semibold tracking-tight">{en.filters.chips.zone}</p>
          <Button
            type="button"
            variant="outline"
            onClick={() => setFilters({ zone: null })}
            className="self-start font-normal"
          >
            <X aria-hidden="true" data-icon="inline-start" />
            {en.zone.clear}
          </Button>
        </Part>
      )}
    </div>
  );
}

/** One filter of the sheet, ruled off from the next. */
function Part({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2.5 border-b px-4 py-4 last:border-b-0">{children}</div>;
}

const ANY = 'any';

/** A filter with a few choices, all in sight: "Any" first, which unsets it. */
function OneOf(props: {
  label: string;
  value: string | null;
  /** `name` is what a screen reader says for a choice whose text is short. */
  options: readonly { value: string; label: string; name?: string }[];
  onChange: (value: string | null) => void;
}) {
  const { label, value, options, onChange } = props;
  const labelId = useId();
  return (
    <>
      <p id={labelId} className="font-semibold tracking-tight">
        {label}
      </p>
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={0}
        aria-labelledby={labelId}
        value={value ?? ANY}
        // A tap on the choice already made would leave none: it changes nothing.
        onValueChange={(next) => next !== '' && onChange(next === ANY ? null : next)}
        className="w-full"
      >
        <ToggleGroupItem value={ANY} className="flex-1 font-normal">
          {en.filters.any}
        </ToggleGroupItem>
        {options.map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            aria-label={option.name}
            className="flex-1 font-normal tabular-nums"
          >
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </>
  );
}
