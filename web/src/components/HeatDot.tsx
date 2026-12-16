import { cn } from 'cn';
import { createContext, useContext } from 'react';
import { type HeatLevel, type HeatScale, heatLevel } from '@/domain/colorScale';

export const HEAT_COLOUR: Record<HeatLevel, string> = {
  1: 'bg-heat-1',
  2: 'bg-heat-2',
  3: 'bg-heat-3',
  4: 'bg-heat-4',
  5: 'bg-heat-5',
};

const HeatScaleContext = createContext<HeatScale | null>(null);

/** The scale of the mode on screen, for every dot under it. */
export const HeatScaleProvider = HeatScaleContext.Provider;

/** That scale, for what colours something else than a dot. */
export function useHeatScale(): HeatScale | null {
  return useContext(HeatScaleContext);
}

/**
 * The colour a price per m² has on the map, next to that price: from blue, among the
 * cheapest fifth, to red, among the dearest. Grey when the price is not known, and an
 * empty grey ring when the portal no longer lists it (`listed` is false), like its marker.
 * `marker` draws it as the
 * open marker, with its ink ring, next to what names a place of the map. A screen reader gets
 * none of it: the figure is next to it.
 */
export function HeatDot(props: {
  perM2: number | null;
  listed: boolean;
  marker?: boolean;
  className?: string;
}) {
  const { perM2, listed, marker, className } = props;
  const level = heatLevel(listed ? perM2 : null, useHeatScale());
  let colour = 'bg-input';
  if (!listed) {
    colour = marker ? 'bg-background' : 'border-2 border-input';
  } else if (level !== null) {
    colour = HEAT_COLOUR[level];
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block shrink-0 rounded-full',
        marker ? 'size-3.5 border-2 border-background outline-2 outline-foreground' : 'size-2.5',
        colour,
        className,
      )}
    />
  );
}
