import { cn } from 'cn';
import { type ReactNode, useMemo, useState } from 'react';
import { HEAT_COLOUR, HeatDot, useHeatScale } from '@/components/HeatDot';
import { Segmented } from '@/components/Segmented';
import type { ListingRow, Operation } from '@/data/schema';
import { heatLevel } from '@/domain/colorScale';
import { applyFilters, BEDS, type Filters, isFurnished } from '@/domain/filters';
import {
  daysOnMarket,
  FEW_LISTINGS,
  type Middle,
  priceCuts,
  type Spread,
  segmentColumns,
  segmentFilters,
  segmentTable,
  spreadOf,
} from '@/domain/marketStats';
import type { Marks } from '@/domain/marks';
import { formatAmount, formatPerM2 } from '@/domain/price';
import {
  focusCount,
  NoResults,
  NotLoaded,
  ResultsCount,
  type Waiting,
} from '@/features/list/resultsParts';
import { en } from '@/i18n/en';
import { formatArea, formatInteger, formatPct } from '@/lib/format';
import { useIsPhone } from '@/lib/useIsPhone';
import { useUrlState } from '@/state/urlState';

type Measure = 'price' | 'ppm2' | 'area';

/** The bars of a figure: half as many, twice as wide, where few listings would leave gaps. */
const BARS = 36;
const ENOUGH_FOR_ALL_BARS = 200;

/** The prices of the rents are told to this many pesos: a median has no use for the last three digits. */
const PESOS = 1_000;

const TITLE: Record<Measure, (operation: Operation) => string> = {
  price: (operation) => en.filters.priceTitle[operation],
  ppm2: () => en.filters.ppm2,
  area: () => en.filters.area,
};

function formatMeasure(name: Measure, value: number, operation: Operation): string {
  switch (name) {
    case 'price':
      return formatAmount(
        operation === 'rent' ? Math.round(value / PESOS) * PESOS : value,
        operation,
      );
    case 'ppm2':
      return formatPerM2(value, operation);
    case 'area':
      return formatArea(value);
  }
}

type Props = {
  /** The listings the filters keep. */
  rows: readonly ListingRow[];
  /** Every loaded listing of the mode, for the table by bedrooms (`segmentFilters`). */
  loaded: readonly ListingRow[];
  /** The filters with the price in the mode's own money. */
  filters: Filters;
  marks: Marks;
  /** How many listings the view of the marks is about, whatever the other filters. */
  total: number;
  /** Set while the listings of the mode are not there: `rows` is empty then. */
  waiting: Waiting | null;
  /** Next to the table, which then says itself that there is nothing, and why. */
  tableView: boolean;
};

/**
 * What the matching listings have in common: what is usual of their price, price per m² and
 * area, what that is by bedrooms, how long they have been listed and how many lowered their
 * price. It follows the filters, like the list whose place it takes. On a phone the count of
 * the results is its heading, as it is the list's; on a computer the bar at the top has it.
 */
export function AnalysisPanel(props: Props) {
  const { rows, total, waiting, tableView } = props;
  const phone = useIsPhone();
  if (phone) {
    return (
      <>
        <div className="flex min-h-13 shrink-0 items-center border-b px-4">
          <ResultsCount shown={rows.length} total={total} waiting={waiting} />
        </div>
        <Analysis {...props} />
      </>
    );
  }
  return tableView && (waiting !== null || rows.length === 0) ? null : <Analysis {...props} />;
}

function Analysis({ rows, loaded, filters, marks, total, waiting }: Props) {
  const { op } = useUrlState();
  if (waiting !== null) {
    return <NotLoaded waiting={waiting} />;
  }
  if (rows.length === 0) {
    return <NoResults total={total} onClear={focusCount} />;
  }
  return (
    <section
      aria-label={en.analysis.label}
      className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-5"
    >
      <h3 className="text-md font-semibold tracking-tight tabular-nums max-md:sr-only">
        {en.analysis.title(formatInteger(rows.length))}
      </h3>
      <div className="mt-3 flex flex-col gap-5 max-md:mt-0">
        <MeasureChart name="price" rows={rows} operation={op} />
        <MeasureChart name="ppm2" rows={rows} operation={op} />
        <BedroomTable loaded={loaded} filters={filters} marks={marks} operation={op} />
        <MeasureChart name="area" rows={rows} operation={op} />
        <Facts rows={rows} operation={op} />
      </div>
    </section>
  );
}

/**
 * One figure of the listings: its median in large type, how the listings are spread over its
 * values, and under the bars a line with the half of them around the median. The bars of the
 * price per m² have the colours of the map.
 */
function MeasureChart(props: { name: Measure; rows: readonly ListingRow[]; operation: Operation }) {
  const { name, rows, operation } = props;
  const spread = useMemo(
    () => spreadOf(rows, name, operation, rows.length < ENOUGH_FOR_ALL_BARS ? BARS / 2 : BARS),
    [rows, name, operation],
  );
  if (spread === null) {
    return null;
  }
  const format = (value: number) => formatMeasure(name, value, operation);
  const { count, median, low, high, domain } = spread;
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="font-semibold tracking-tight">
          {TITLE[name](operation)}
          {count < rows.length && (
            <span className="ml-1.5 text-xs font-normal tracking-normal tabular-nums text-muted-foreground">
              {en.analysis.known(formatInteger(count))}
            </span>
          )}
        </h4>
        <p className="whitespace-nowrap text-xs text-muted-foreground">
          {en.analysis.median}{' '}
          <span className="ml-0.5 text-xl font-bold tracking-tight tabular-nums text-foreground">
            {format(median)}
          </span>
        </p>
      </div>
      <Bars spread={spread} coloured={name === 'ppm2'} />
      <p className="mt-1 flex justify-between gap-2 text-xs whitespace-nowrap tabular-nums text-muted-foreground">
        <span aria-hidden="true">{format(domain.min)}</span>
        <span className="text-center text-foreground-soft narrow:whitespace-normal">
          {en.analysis.half(format(low), format(high))}
        </span>
        <span aria-hidden="true">{format(domain.max)}</span>
      </p>
    </section>
  );
}

/** For the eye alone: the figures around them say the same in words. */
function Bars({ spread, coloured }: { spread: Spread; coloured: boolean }) {
  const scale = useHeatScale();
  const { bars, domain, low, median, high } = spread;
  const top = Math.max(1, ...bars);
  const width = domain.max - domain.min;
  /** Where a value is along the bars, in percent. */
  const place = (value: number) => Math.min(Math.max(((value - domain.min) / width) * 100, 0), 100);
  return (
    <div aria-hidden="true" className="mt-1.5">
      <div className="flex h-12 items-end gap-px">
        {bars.map((count, index) => {
          const middle = domain.min + ((index + 0.5) * width) / bars.length;
          const level = coloured ? heatLevel(middle, scale) : null;
          return (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: the bars are fixed slices of the axis
              key={index}
              className={cn('flex-1', level === null ? 'bg-steel' : HEAT_COLOUR[level])}
              style={{ height: count === 0 ? 0 : `${Math.max((count / top) * 100, 4)}%` }}
            />
          );
        })}
      </div>
      <div className="relative mt-1 h-2.5">
        <span className="absolute inset-x-0 top-1 h-0.5 bg-border" />
        <span
          data-half
          className="absolute top-[3px] h-1 bg-foreground"
          style={{ left: `${place(low)}%`, right: `${100 - place(high)}%` }}
        />
        <span
          data-median
          className="absolute top-0 h-2.5 w-1 -translate-x-1/2 bg-foreground outline-2 outline-background"
          style={{ left: `${place(median)}%` }}
        />
      </div>
    </div>
  );
}

const TABLE_MEASURES = ['ppm2', 'price'] as const;

/**
 * The median price, or price per m², by bedrooms and by furnishing (the rents) or type (the
 * sales). The filters that choose among those do not shorten it: it is there to compare.
 */
function BedroomTable(props: {
  loaded: readonly ListingRow[];
  filters: Filters;
  marks: Marks;
  operation: Operation;
}) {
  const { loaded, filters, marks, operation } = props;
  const [measure, setMeasure] = useState<(typeof TABLE_MEASURES)[number]>('ppm2');
  const { columns, table } = useMemo(() => {
    const shown = segmentColumns(operation, filters.type);
    const rows = applyFilters(loaded, segmentFilters(filters), marks);
    return { columns: shown, table: segmentTable(rows, measure, shown) };
  }, [loaded, filters, marks, operation, measure]);
  const { bedrooms } = en.analysis;
  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h4 className="font-semibold tracking-tight">{bedrooms.title}</h4>
        <Segmented
          look="filled"
          size="small"
          label={bedrooms.measure}
          value={measure}
          options={TABLE_MEASURES.map((value) => ({ value, label: en.filters[value] }))}
          onChange={setMeasure}
        />
      </div>
      <table
        aria-label={bedrooms.title}
        className="mt-1.5 w-full table-fixed border-collapse tabular-nums"
      >
        <thead>
          <tr className="border-b text-xs text-muted-foreground">
            <th scope="col" className="w-18 py-1.5 text-left font-normal narrow:w-14">
              {bedrooms.column}
            </th>
            {columns.map((column) => (
              <th key={column} scope="col" className="py-1.5 text-right font-normal">
                {bedrooms.columns[column]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {BEDS.map((beds, row) => (
            <tr key={beds} className="border-b">
              <th scope="row" className="text-left font-medium">
                {en.filters.bedsOption(formatInteger(beds), beds === BEDS.at(-1))}
              </th>
              {columns.map((column, index) => (
                <Cell
                  key={column}
                  middle={table[row]?.[index] ?? { count: 0, median: null }}
                  measure={measure}
                  operation={operation}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {bedrooms.note[operation](formatInteger(FEW_LISTINGS))}
      </p>
    </section>
  );
}

function Cell(props: {
  middle: Middle;
  measure: (typeof TABLE_MEASURES)[number];
  operation: Operation;
}) {
  const { middle, measure, operation } = props;
  const { count, median } = middle;
  if (median === null) {
    return <td className="h-11 text-right text-muted-foreground">{en.shell.missing}</td>;
  }
  return (
    <td className="h-11 text-right">
      <span
        className={cn(
          'block whitespace-nowrap',
          count < FEW_LISTINGS ? 'text-muted-foreground' : 'font-medium',
        )}
      >
        {measure === 'ppm2' && <HeatDot perM2={median} listed className="mr-1.5" />}
        {formatMeasure(measure, median, operation)}
      </span>
      <span className="block text-xs text-muted-foreground">{formatInteger(count)}</span>
    </td>
  );
}

/** What is said in a figure each: the time on the market, the price cuts, and the furnished. */
function Facts({ rows, operation }: { rows: readonly ListingRow[]; operation: Operation }) {
  const { days, cuts, furnished } = useMemo(
    () => ({
      days: daysOnMarket(rows),
      cuts: priceCuts(rows),
      furnished: rows.filter((row) => isFurnished(row, 'yes')).length,
    }),
    [rows],
  );
  const { analysis } = en;
  const share = (count: number) => formatPct((count / rows.length) * 100);
  return (
    <dl className="flex gap-4 border-t pt-3 tabular-nums">
      <Fact
        name={analysis.days}
        value={days.median === null ? en.shell.missing : formatInteger(days.median)}
        detail={analysis.daysOf(formatInteger(days.count))}
      />
      <Fact
        name={analysis.cuts}
        value={share(cuts.count)}
        detail={
          cuts.median === null
            ? analysis.noCuts
            : analysis.cutsBy(formatInteger(cuts.count), formatPct(cuts.median))
        }
      />
      {/* The portal does not say it of a home for sale. */}
      {operation === 'rent' && (
        <Fact
          name={analysis.furnished}
          value={share(furnished)}
          detail={analysis.furnishedOf(formatInteger(furnished))}
        />
      )}
    </dl>
  );
}

function Fact(props: { name: string; value: ReactNode; detail: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <dt className="text-xs text-muted-foreground">{props.name}</dt>
      <dd className="text-base font-bold tracking-tight">{props.value}</dd>
      <dd className="text-xs text-muted-foreground">{props.detail}</dd>
    </div>
  );
}
