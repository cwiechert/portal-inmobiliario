import { cn } from 'cn';
import { ChevronDown, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { HEAT_COLOUR } from '@/components/HeatDot';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import type { Operation } from '@/data/schema';
import { type HeatScale, heatLevel } from '@/domain/colorScale';
import { histogram, type RangeDomain, type RangeName } from '@/domain/filters';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';
import { boundTextAlone, RANGE_NAME, rangeText } from './labels';

/** With the 90 days of the days on market, each bar is three of them. */
const BARS = 30;
/** A typed bound keeps at most this many digits, like the URL. */
const MAX_DIGITS = 12;

type Props = {
  name: RangeName;
  /** The mode: the prices of a rent are in pesos, those of a sale in UF. */
  operation: Operation;
  /** What the range is, in full: `Price per month`. */
  title: string;
  min: number | null;
  max: number | null;
  /** The ends of the slider; null when no listing has the value. */
  domain: RangeDomain | null;
  /** The values of the listings every other filter keeps: the bars over the slider. */
  values: readonly number[];
  /** Colours the bars as the map colours the markers (the price per m² alone). */
  scale?: HeatScale | null;
  onChange: (min: number | null, max: number | null) => void;
  /** Under the fields: what the range reads, or what it can never match. */
  note?: string | null;
};

/**
 * A range to filter by (price, area, price per m², days on market): its name with the bounds
 * that are set, and under them how the listings are spread over the values, with a slider on
 * that chart. What the range leaves out is grey. The name unfolds a field for each end, to
 * type an exact figure. Dragging only moves the thumbs; the filter changes when the thumb is
 * let go, so the map and the list are not redrawn on every pixel.
 */
export function RangeEditor(props: Props) {
  const { name, operation, title, min, max, domain, values, scale, onChange, note } = props;
  const format = (value: number) => boundTextAlone(name, value, operation);
  const [unfolded, setUnfolded] = useState(false);
  const unfold = useRef<HTMLButtonElement>(null);
  const fieldsId = useId();
  const noteId = useId();
  // Where the thumbs are while one is being dragged, with the bounds the drag started from: once
  // the filter changes, by this slider or by anything else, the thumbs show the filter again.
  // (For a key press the slider reports the release before the move, so clearing this on
  // release alone would leave it set.)
  const [drag, setDrag] = useState<{
    thumbs: [number, number];
    min: number | null;
    max: number | null;
  } | null>(null);
  if (drag && (drag.min !== min || drag.max !== max)) {
    setDrag(null); // during render, as React allows for state that follows a prop
  }
  const dragged = drag && drag.min === min && drag.max === max ? drag.thumbs : null;

  // The smaller bound always goes first, whichever field it was typed in.
  const change = (nextMin: number | null, nextMax: number | null) => {
    if (nextMin !== null && nextMax !== null && nextMin > nextMax) {
      onChange(nextMax, nextMin);
    } else {
      onChange(nextMin, nextMax);
    }
  };

  const clamp = (value: number) =>
    domain ? Math.min(Math.max(value, domain.min), domain.max) : value;
  const low = clamp(min ?? domain?.min ?? 0);
  const high = clamp(max ?? domain?.max ?? 0);
  const [thumbLow, thumbHigh] = dragged ?? [low, high];
  // A thumb at an end of the track stands for "no bound" on that side.
  const fromThumb = (value: number, end: 'min' | 'max') =>
    domain && value === domain[end] ? null : value;
  const shownMin = dragged ? fromThumb(thumbLow, 'min') : min;
  const shownMax = dragged ? fromThumb(thumbHigh, 'max') : max;

  // Only the thumb that moved changes its bound: a bound typed beyond the track stays as typed.
  const commit = ([nextLow, nextHigh]: number[]) => {
    setDrag(null);
    if (nextLow === undefined || nextHigh === undefined) {
      return;
    }
    change(
      nextLow === low ? min : fromThumb(nextLow, 'min'),
      nextHigh === high ? max : fromThumb(nextHigh, 'max'),
    );
  };

  const set = shownMin !== null || shownMax !== null;
  const bars = domain ? histogram(values, domain, BARS) : [];
  const top = Math.max(1, ...bars);
  const barWidth = domain ? (domain.max - domain.min) / BARS : 0;

  const fold = () => {
    unfold.current?.focus();
    setUnfolded(false);
  };

  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would need a legend, and its box does not take part in the layout around it
    <div
      role="group"
      aria-label={title}
      aria-describedby={unfolded && note ? noteId : undefined}
      className="flex flex-col"
    >
      <div className="flex min-h-6 flex-wrap items-center gap-x-1 max-md:min-h-11">
        <button
          ref={unfold}
          type="button"
          aria-expanded={unfolded}
          aria-controls={fieldsId}
          title={en.filters.typeBounds}
          onClick={() => setUnfolded(!unfolded)}
          className="flex items-center gap-1 rounded-sm font-semibold tracking-tight max-md:min-h-11 max-md:min-w-11"
        >
          {RANGE_NAME[name]}
          <ChevronDown
            aria-hidden="true"
            className={cn('size-3.5 text-muted-foreground', unfolded && 'rotate-180')}
          />
        </button>
        <p
          className={cn(
            'ml-auto whitespace-nowrap tabular-nums',
            set ? 'text-foreground' : 'text-muted-foreground',
          )}
        >
          {rangeText(name, shownMin, shownMax, operation)}
        </p>
        {(min !== null || max !== null) && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={en.filters.remove(title)}
            onClick={() => {
              // The button goes away with the bounds.
              unfold.current?.focus();
              onChange(null, null);
            }}
            className="-mr-1.5 max-md:-mr-3.5 max-md:size-11"
          >
            <X aria-hidden="true" />
          </Button>
        )}
      </div>
      {/* As high without a slider (the listings are not there yet), so nothing moves. */}
      <div className="flex h-14 flex-col justify-end max-md:h-[76px]">
        {domain && (
          <>
            <div
              aria-hidden="true"
              className="flex min-h-0 flex-1 items-end gap-px px-[3px] max-md:px-1"
            >
              {bars.map((count, index) => {
                // Chosen when the range reaches into the bar's slice, however little: a short
                // range (up to 3 days) still paints the bar its listings are in.
                const start = domain.min + index * barWidth;
                const chosen = start <= thumbHigh && start + barWidth > thumbLow;
                const level = scale ? heatLevel(start + barWidth / 2, scale) : null;
                const colour = level === null ? 'bg-foreground' : HEAT_COLOUR[level];
                return (
                  <span
                    // biome-ignore lint/suspicious/noArrayIndexKey: the bars are fixed slices of the track
                    key={index}
                    data-bar={chosen ? 'in' : 'out'}
                    className={cn('flex-1', chosen ? colour : 'bg-ash')}
                    style={{ height: count === 0 ? 0 : `${Math.max((count / top) * 100, 6)}%` }}
                  />
                );
              })}
            </div>
            <Slider
              min={domain.min}
              max={domain.max}
              step={domain.step}
              minStepsBetweenThumbs={1}
              value={[thumbLow, thumbHigh]}
              onValueChange={([nextLow, nextHigh]) => {
                if (nextLow !== undefined && nextHigh !== undefined) {
                  setDrag({ thumbs: [nextLow, nextHigh], min, max });
                }
              }}
              onValueCommit={commit}
              // The browser took the finger for a scroll: the slider hears no release, so the
              // thumbs go back to the filter here.
              onPointerCancel={() => setDrag(null)}
              // Its line is the foot of the bars, so the box around that line (which takes the
              // pointer, and on a phone has room for a finger) reaches up over them.
              className="-mt-[7px] max-md:-mt-[21px]"
              thumbLabels={[en.filters.minOf(title), en.filters.maxOf(title)]}
              thumbTexts={[
                shownMin === null ? en.filters.noMin : format(shownMin),
                shownMax === null ? en.filters.noMax : format(shownMax),
              ]}
            />
          </>
        )}
      </div>
      <div
        id={fieldsId}
        data-range-fields
        hidden={!unfolded}
        className="flex flex-col gap-1.5 pt-1"
      >
        {unfolded && (
          <>
            <div className="flex gap-2">
              <BoundField
                label={en.filters.min}
                placeholder={en.filters.noMin}
                value={min}
                onCommit={(value) => change(value, max)}
                onEscape={fold}
              />
              <BoundField
                label={en.filters.max}
                placeholder={en.filters.noMax}
                value={max}
                onCommit={(value) => change(min, value)}
                onEscape={fold}
              />
            </div>
            {note && (
              <p id={noteId} className="text-xs tabular-nums text-muted-foreground">
                {note}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/**
 * One end of the range as a number that can be typed; empty means no bound. Esc leaves what was
 * typed out and folds the fields; it goes no further, or it would close the open listing too.
 */
function BoundField(props: {
  label: string;
  placeholder: string;
  value: number | null;
  onCommit: (value: number | null) => void;
  onEscape: () => void;
}) {
  const { label, placeholder, value, onCommit, onEscape } = props;
  const id = useId();
  // What is being typed; null while the field shows the filter's own value.
  const [typed, setTyped] = useState<string | null>(null);

  const commit = () => {
    if (typed === null) {
      return;
    }
    // A bound is whole: decimals typed after a comma, or after a point that does not part
    // thousands (`62,5`, `62.5`), are left out and not read as more digits.
    const whole = typed.trim().replace(/,\d*$|\.\d{1,2}$/, '');
    const digits = whole.replace(/\D/g, '').slice(0, MAX_DIGITS);
    setTyped(null);
    onCommit(digits === '' ? null : Number(digits));
  };

  return (
    <label
      htmlFor={id}
      className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-muted-foreground"
    >
      {label}
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        value={typed ?? (value === null ? '' : formatInteger(value))}
        onChange={(event) => setTyped(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            commit();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            // At once: the field hears that it loses the focus, which would apply the text.
            flushSync(() => setTyped(null));
            onEscape();
          }
        }}
        className="h-8 bg-background px-2 text-foreground tabular-nums"
      />
    </label>
  );
}
