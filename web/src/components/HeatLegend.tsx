import { cn } from 'cn';
import { HEAT_LEVELS } from '@/domain/colorScale';
import { en } from '@/i18n/en';
import { HEAT_COLOUR } from './HeatDot';

/**
 * What the colours of the markers and of the dots of the rows say, where the filters (whose bars
 * of the price per m² have the same colours) are not on screen.
 */
export function HeatLegend({ className }: { className?: string }) {
  return (
    <p className={cn('flex items-center gap-1.5 text-xs text-muted-foreground', className)}>
      {en.map.heat.name}
      <span className="sr-only">: </span>
      <span>{en.map.heat.low}</span>
      <span aria-hidden="true" className="flex gap-0.5">
        {HEAT_LEVELS.map((level) => (
          <span key={level} className={cn('size-2.5 rounded-full', HEAT_COLOUR[level])} />
        ))}
      </span>
      <span>{en.map.heat.high}</span>
    </p>
  );
}
