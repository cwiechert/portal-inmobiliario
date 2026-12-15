import { PenLine, X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { useMap } from 'react-map-gl/maplibre';
import { Button } from '@/components/ui/button';
import { MIN_CORNERS, type Zone, zoneFromBounds } from '@/domain/zone';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';
import { useIsPhone } from '@/lib/useIsPhone';
import { finishDraft, useUiStore } from '@/state/uiStore';

type Props = {
  /** The zone that filters the listings now, or null. */
  zone: Zone | null;
  onZone: (zone: Zone | null) => void;
};

/**
 * The buttons over the map that start, finish and clear the zone. A zone is drawn with clicks on
 * the map; "Use the visible map" takes the view as it is instead, which is also the way to set a
 * zone with the keyboard alone.
 */
export function ZoneControls({ zone, onZone }: Props) {
  const draft = useUiStore((state) => state.draft);
  const drawing = draft !== null;
  const phone = useIsPhone();
  const { current: map } = useMap();
  const hint = useId();
  const start = useRef<HTMLButtonElement>(null);
  const strip = useRef<HTMLDivElement>(null);

  // Starting and ending swap the buttons: the one that had the focus is gone, so it is placed
  // again, on the instructions when drawing starts and back on the start button when it ends.
  const wasDrawing = useRef(drawing);
  useEffect(() => {
    if (wasDrawing.current !== drawing) {
      wasDrawing.current = drawing;
      (drawing ? strip : start).current?.focus({ preventScroll: true });
    }
  }, [drawing]);

  // Esc leaves the drawing, and only that: the side panel, which also closes on Esc, stays.
  useEffect(() => {
    if (!drawing) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      // An open list or dialog (Account) closes first, or a field of a range leaves out what is
      // being typed in it, and the drawing stays.
      const inOverlay =
        event.target instanceof Element &&
        event.target.closest('[role="dialog"], [role="listbox"], [data-typing]') !== null;
      if (event.key === 'Escape' && !inOverlay) {
        event.preventDefault();
        useUiStore.getState().endDraft();
      }
    };
    document.addEventListener('keydown', onKeyDown, { capture: true });
    return () => document.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [drawing]);

  // A drawing does not outlive the map.
  useEffect(() => () => useUiStore.getState().endDraft(), []);

  const takeView = () => {
    if (!map) {
      return;
    }
    const bounds = map.getBounds();
    useUiStore.getState().endDraft();
    onZone(
      zoneFromBounds([
        [bounds.getWest(), bounds.getSouth()],
        [bounds.getEast(), bounds.getNorth()],
      ]),
    );
  };

  if (!drawing) {
    return (
      <div className="pointer-events-auto flex gap-1.5">
        <Button
          ref={start}
          type="button"
          variant="outline"
          size="sm"
          onClick={() => useUiStore.getState().startDraft()}
          className="border-transparent shadow-overlay"
        >
          <PenLine aria-hidden="true" data-icon="inline-start" />
          {zone ? en.zone.redraw : en.zone.draw}
        </Button>
        {zone && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              // This button goes away with the zone.
              start.current?.focus({ preventScroll: true });
              onZone(null);
            }}
            className="border-transparent shadow-overlay"
          >
            <X aria-hidden="true" data-icon="inline-start" />
            {en.zone.clear}
          </Button>
        )}
      </div>
    );
  }

  const canFinish = draft.length >= MIN_CORNERS;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would need a legend that repeats the hint
    <div
      ref={strip}
      role="group"
      tabIndex={-1}
      aria-label={en.zone.drawing}
      aria-describedby={hint}
      className="pointer-events-auto flex w-72 max-w-full flex-col gap-2 rounded-md bg-background p-2.5 text-xs shadow-overlay outline-none max-md:w-full"
    >
      <p id={hint} className="text-foreground-soft">
        {phone ? en.zone.hintTouch : en.zone.hint}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          aria-disabled={!canFinish}
          onClick={() => finishDraft(onZone)}
        >
          {en.zone.finish}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={takeView}>
          {en.zone.useView}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => useUiStore.getState().endDraft()}
        >
          {en.zone.cancel}
        </Button>
      </div>
      <p aria-live="polite" className="tabular-nums text-muted-foreground">
        {en.zone.corners(formatInteger(draft.length))}
      </p>
    </div>
  );
}
