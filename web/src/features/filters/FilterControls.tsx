import { Search, X } from 'lucide-react';
import { type ReactNode, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Toggle } from '@/components/ui/toggle';
import { useRates } from '@/data/rates';
import type { ListingRow } from '@/data/schema';
import type { HeatScale } from '@/domain/colorScale';
import {
  applyFilters,
  BATHS,
  BEDS,
  choiceCounts,
  countUndated,
  FURNISHED,
  inOwnMoney,
  NEW_DAYS,
  priceInMoney,
  RANGES,
  type RangeName,
  rangeChange,
  rangeDomains,
  rangeValues,
  TYPES,
} from '@/domain/filters';
import { type Marks, MINE } from '@/domain/marks';
import { type Money, moneyFactor, OWN_MONEY } from '@/domain/price';
import { CUTS } from '@/domain/priceHistory';
import { en } from '@/i18n/en';
import { formatInteger, formatPct } from '@/lib/format';
import { useUrlState } from '@/state/urlState';
import { Choice } from './Choice';
import { RANGE_NAME } from './labels';
import { OPTION, OptionCount, Options } from './Options';
import { RangeEditor } from './RangeEditor';

export type FilterData = {
  /**
   * Every loaded listing: the sliders are measured on the listed ones, and the bars and the
   * counts are of the ones the other filters keep.
   */
  rows: readonly ListingRow[];
  /** What the user made of them: the view of the marks is one of the filters. */
  marks: Marks;
  /** The colours of the map, which the bars of the price per m² have too. */
  scale: HeatScale | null;
  /** False while the listings of the mode are not there: nothing is counted then. */
  ready: boolean;
};

/** `[data-filter-search]`: where the focus goes when "Clear filters" goes away. */
export function focusFilterSearch() {
  document.querySelector<HTMLElement>('[data-filter-search]')?.focus();
}

/**
 * The filters, each with the data it works on: a range shows how the listings are spread over
 * its values, and a choice how many it leaves. They act at once, and every one lives in the
 * URL, so a copied link shows the same listings. They are the column next to the map, and the
 * inside of the sheet where there is no room for it (`inSheet`). Two filters are set from the
 * list (the outliers) and from the map (the zone): the sheet, which covers those, has the first
 * one always, and either place has the one that is set, so it can be taken away where the
 * others are.
 * Every control has the same weight of letter, set or not: one that is set is told by its
 * colour. The name of a filter is in semibold.
 */
export function FilterControls({
  rows,
  marks,
  scale,
  ready,
  inSheet,
}: FilterData & {
  inSheet?: boolean;
}) {
  const { op, filters, setFilters } = useUrlState();
  // The price may be set in the other money of the mode (UF for a rent, pesos for a sale): its
  // range is drawn in it, and the checks read it in the mode's own at the UF of today.
  const ufClp = useRates().data?.uf_clp ?? null;
  const money = filters.cur ?? OWN_MONEY[op];
  const own = useMemo(() => inOwnMoney(filters, op, ufClp), [filters, op, ufClp]);
  const domains = useMemo(() => rangeDomains(rows, op, money, ufClp), [rows, op, money, ufClp]);
  const values = useMemo(() => {
    const valuesOf = (name: RangeName) => rangeValues(applyFilters(rows, own, marks, name), name);
    const factor = moneyFactor(op, money, ufClp);
    return {
      price: factor === null ? [] : valuesOf('price').map((value) => value * factor),
      area: valuesOf('area'),
      ppm2: valuesOf('ppm2'),
      days: valuesOf('days'),
    };
  }, [rows, own, marks, op, money, ufClp]);
  const undated = useMemo(() => countUndated(rows, own, marks), [rows, own, marks]);
  const counts = useMemo(
    () => (ready ? choiceCounts(rows, own, marks) : null),
    [ready, rows, own, marks],
  );
  const setMoney = (next: Money) => setFilters(priceInMoney(filters, op, next, ufClp));

  const range = (name: RangeName, note: string | null = null) => (
    <RangeEditor
      name={name}
      operation={op}
      title={name === 'price' ? en.filters.priceTitle[op] : RANGE_NAME[name]}
      min={filters[RANGES[name].min]}
      max={filters[RANGES[name].max]}
      domain={domains[name]}
      values={values[name]}
      scale={name === 'ppm2' ? scale : null}
      onChange={(min, max) => setFilters(rangeChange(name, min, max))}
      note={note}
      money={name === 'price' ? { value: money, onChange: setMoney } : undefined}
    />
  );

  // In the column these two go away with their filter. The sheet takes care of its own focus.
  const handOnFocus = () => {
    if (!inSheet) {
      focusFilterSearch();
    }
  };

  return (
    <div className="flex flex-col gap-3.5 text-sm max-md:gap-5">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          data-filter-search
          type="search"
          name="q"
          aria-label={en.filters.search}
          placeholder={en.filters.searchPlaceholder}
          autoComplete="off"
          spellCheck={false}
          value={filters.q}
          onChange={(event) => setFilters({ q: event.target.value }, { typing: true })}
          className="h-9 bg-background pl-8.5"
        />
      </div>

      <Options
        label={en.filters.type}
        options={TYPES.map((value, index) => ({
          value,
          label: en.filters.types[value],
          count: counts?.type[index] ?? null,
        }))}
        chosen={filters.type === null ? [] : [filters.type]}
        onChange={(chosen) => setFilters({ type: theNew(chosen, filters.type) })}
      />

      {range(
        'price',
        money === OWN_MONEY[op] ? en.filters.priceNote[op] : en.filters.priceNoteOther[op],
      )}
      {range('area')}
      {range('ppm2', en.filters.ppm2Note[op])}
      {range('days', undated > 0 ? en.filters.undated(formatInteger(undated)) : null)}

      <Named name={en.filters.bedrooms}>
        <Options
          label={en.filters.bedrooms}
          stacked
          options={BEDS.map((value, index) => {
            const orMore = index === BEDS.length - 1;
            return {
              value,
              label: en.filters.bedsOption(formatInteger(value), orMore),
              name: en.filters.bedsLabel(formatInteger(value), orMore),
              count: counts?.beds[index] ?? null,
            };
          })}
          chosen={filters.beds}
          onChange={(beds) => setFilters({ beds })}
        />
      </Named>

      <Named name={en.filters.bathrooms}>
        <Options
          label={en.filters.bathrooms}
          stacked
          options={BATHS.map((value, index) => ({
            value,
            label: en.filters.bathsOption(formatInteger(value)),
            name: en.filters.bathsAtLeast(formatInteger(value)),
            count: counts?.baths[index] ?? null,
          }))}
          chosen={filters.baths === null ? [] : [filters.baths]}
          onChange={(chosen) => setFilters({ baths: theNew(chosen, filters.baths) })}
        />
      </Named>

      {/* The portal does not say whether a home for sale is furnished. */}
      {op === 'rent' && (
        <Options
          label={en.filters.furnishing}
          options={FURNISHED.map((value, index) => ({
            value,
            label: en.filters.furnished[value],
            count: counts?.furn[index] ?? null,
          }))}
          chosen={filters.furn === null ? [] : [filters.furn]}
          onChange={(chosen) => setFilters({ furn: theNew(chosen, filters.furn) })}
        />
      )}

      <Named name={en.filters.cut}>
        <Options
          label={en.filters.cut}
          stacked
          options={CUTS.map((value, index) => ({
            value,
            label: en.filters.cutOption(formatPct(value)),
            name: en.filters.cutLabel(formatPct(value)),
            count: counts?.cut[index] ?? null,
          }))}
          chosen={filters.cut === null ? [] : [filters.cut]}
          onChange={(chosen) => setFilters({ cut: theNew(chosen, filters.cut) })}
        />
        <p className="text-xs text-muted-foreground">{en.filters.cutNote}</p>
      </Named>

      <div className="flex gap-1">
        {/* The title is what a screen reader says after the name, too. */}
        <Toggle
          pressed={filters.fresh}
          onPressedChange={(fresh) => setFilters({ fresh })}
          title={en.filters.freshHint(formatInteger(NEW_DAYS))}
          aria-label={
            counts ? en.filters.choice(en.filters.fresh, formatInteger(counts.fresh)) : undefined
          }
          data-empty={counts?.fresh === 0 || undefined}
          className={`${OPTION} flex-1`}
        >
          {en.filters.fresh}
          {counts && <OptionCount count={counts.fresh} />}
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

      {(inSheet || filters.outl) && (
        <Named name={en.sheet.outliers}>
          <Toggle
            pressed={filters.outl}
            onPressedChange={(outl) => {
              handOnFocus();
              setFilters({ outl });
            }}
            className={`${OPTION} self-start px-3`}
          >
            {en.results.showOutliersLabel}
          </Toggle>
          <p className="text-xs text-muted-foreground">{en.sheet.outliersHint}</p>
        </Named>
      )}
      {/* A zone is drawn on the map; here it can only be taken away. */}
      {filters.zone !== null && (
        <Named name={en.sheet.zone}>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              handOnFocus();
              setFilters({ zone: null });
            }}
            className="self-start font-normal"
          >
            <X aria-hidden="true" data-icon="inline-start" />
            {en.zone.clear}
          </Button>
        </Named>
      )}
    </div>
  );
}

/** For a filter of one choice: the one just pressed takes the place of the one before it. */
function theNew<T>(chosen: readonly T[], before: T | null): T | null {
  return chosen.find((value) => value !== before) ?? null;
}

/** A filter under its name. The name is for the eye: the group of buttons has it too. */
function Named({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p aria-hidden="true" className="font-semibold tracking-tight">
        {name}
      </p>
      {children}
    </div>
  );
}
