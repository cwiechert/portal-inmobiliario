import { cn } from 'cn';
import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Slider } from '@/components/ui/slider';
import { histogram, type RangeDomain, type RangeName } from '@/domain/filters';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';
import { RANGE_FORMAT, rangeText } from './labels';

const BARS = 24;
/** A typed bound keeps at most this many digits, like the URL. */
const MAX_DIGITS = 12;

type EditorProps = {
  name: RangeName;
  /** What the range is called over its slider: `Price per month`. */
  title: string;
  min: number | null;
  max: number | null;
  /** The ends of the slider; null when no listing has the value. */
  domain: RangeDomain | null;
  /** The bars over the slider, from `rangeBars`. */
  bars: readonly number[];
  onChange: (min: number | null, max: number | null) => void;
  /** A line under the fields: what the range reads, or what it can never match. */
  note?: string | null;
  /** The id of that line, for whatever it describes. */
  noteId?: string;
};

type Props = Omit<EditorProps, 'bars' | 'noteId'> & {
  /** The text of the button in the bar. */
  label: string;
  /** The values of the listings every other filter keeps, read when the popover opens. */
  values: () => number[];
};

/** How many of `values` fall under each bar of a slider; no bars without a slider. */
export function rangeBars(values: readonly number[], domain: RangeDomain | null): number[] {
  return domain ? histogram(values, domain, BARS) : [];
}

/**
 * One range of the bar (price, area, price per m², days on market): a button that opens a slider
 * over a small histogram, with a field for each end. Dragging only moves the thumbs; the filter
 * changes when the thumb is let go, so the map and the list are not redrawn on every pixel.
 */
export function RangeFilter(props: Props) {
  const { name, label, title, min, max, note } = props;
  const active = min !== null || max !== null;
  // The name starts with the text of the button, so asking for it by voice still finds it.
  const bounds = active ? en.filters.chips.range(label, rangeText(name, min, max)) : undefined;
  const noteId = useId();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={bounds}
          data-active={active || undefined}
          className="border-input font-normal data-active:border-primary data-active:bg-primary-wash data-active:text-primary data-active:hover:bg-primary/15"
        >
          {label}
          <ChevronDown
            aria-hidden="true"
            data-icon="inline-end"
            className="text-muted-foreground"
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={title}
        // Said when the popover opens, after its name.
        aria-describedby={note ? noteId : undefined}
        className="w-72 gap-3 p-3"
      >
        <OpenRange {...props} noteId={noteId} />
      </PopoverContent>
    </Popover>
  );
}

/**
 * The inside of the popover: it exists only while the popover is open, so nothing is counted
 * for a closed one. The listings can change under an open one (they arrive, or the browser goes
 * back to other filters or to the other mode), and the bars with them.
 */
function OpenRange({ values, ...props }: Props & { noteId: string }) {
  return <RangeEditor {...props} bars={rangeBars(values(), props.domain)} />;
}

/**
 * A range to edit: its bounds in words, the slider under its bars, and a field for each end. It
 * is the inside of the popover, and on a phone a part of the filter sheet.
 */
export function RangeEditor(props: EditorProps) {
  const { name, title, min, max, domain, bars, onChange, note, noteId } = props;
  const format = RANGE_FORMAT[name];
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

  const top = Math.max(1, ...bars);
  const barWidth = domain ? (domain.max - domain.min) / BARS : 0;

  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold tracking-tight">{title}</p>
        <p className="text-xs tabular-nums text-foreground-soft">
          {rangeText(name, shownMin, shownMax)}
        </p>
      </div>
      {domain && (
        <div className="flex flex-col gap-1.5 max-md:gap-0">
          <div aria-hidden="true" className="flex h-10 items-end gap-px px-[7px] max-md:px-2.5">
            {bars.map((count, index) => {
              // Chosen when the range reaches into the bar's slice, however little: a short
              // range (up to 3 days) still paints the bar its listings are in.
              const start = domain.min + index * barWidth;
              const chosen = start <= thumbHigh && start + barWidth > thumbLow;
              return (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: the bars are fixed slices of the track
                  key={index}
                  className={cn('flex-1 rounded-t-[1px]', chosen ? 'bg-chart-3' : 'bg-chart-1')}
                  style={{ height: count === 0 ? 0 : `${Math.max((count / top) * 100, 5)}%` }}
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
            // On a phone the slider keeps 44 px of room for the finger on a thumb: it reaches up
            // over the bars, so the track stays right under them.
            className="max-md:-mt-3"
            thumbLabels={[en.filters.minOf(title), en.filters.maxOf(title)]}
            thumbTexts={[
              shownMin === null ? en.filters.noMin : format(shownMin),
              shownMax === null ? en.filters.noMax : format(shownMax),
            ]}
          />
        </div>
      )}
      <div className="flex items-end gap-2">
        <BoundField
          label={en.filters.min}
          placeholder={en.filters.noMin}
          value={min}
          onCommit={(value) => change(value, max)}
        />
        <BoundField
          label={en.filters.max}
          placeholder={en.filters.noMax}
          value={max}
          onCommit={(value) => change(min, value)}
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-disabled={min === null && max === null}
          onClick={() => (min !== null || max !== null) && onChange(null, null)}
          className="font-normal"
        >
          {en.filters.reset}
        </Button>
      </div>
      {note && (
        <p id={noteId} className="text-xs tabular-nums text-muted-foreground">
          {note}
        </p>
      )}
    </>
  );
}

/** One end of the range as a number that can be typed; empty means no bound. */
function BoundField(props: {
  label: string;
  placeholder: string;
  value: number | null;
  onCommit: (value: number | null) => void;
}) {
  const { label, placeholder, value, onCommit } = props;
  const id = useId();
  // What is being typed; null while the field shows the filter's own value.
  const [typed, setTyped] = useState<string | null>(null);

  const commit = () => {
    if (typed === null) {
      return;
    }
    const digits = typed.replace(/\D/g, '').slice(0, MAX_DIGITS);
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
          }
        }}
        className="h-7 px-2 text-foreground tabular-nums"
      />
    </label>
  );
}
