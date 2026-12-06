import * as React from "react"
import { cn } from "cn"
import { Slider as SliderPrimitive } from "radix-ui"

// From the shadcn registry, then adapted to the app's direction (design amendment 15):
// each thumb takes a name and its value in words for a screen reader, the keyboard focus is
// the outline of index.css, and the thumb is an ink ring on paper. Below 768 px (the phone
// layout) the slider sits in a sheet that scrolls, so there a finger means to scroll unless
// it takes a thumb and goes sideways: the thumbs are larger and each takes a finger in a
// square of at least 44 px, the rest of the slider lets a touch through (on the track it
// would move the nearest thumb there), and a finger that goes up or down scrolls the sheet
// from a thumb too (`touch-pan-y`). At every width, a pointer that goes down where two thumbs
// are close together moves the one it means (see `thumbsFor`).

/** A finger has to go this far sideways, and further than up or down, to move a thumb. */
const SIDEWAYS_PX = 4

const THUMB = '[data-slot="slider-thumb"]'

/** Focus without scrolling to the thumb or drawing the keyboard's outline on it. */
function take(thumb: HTMLElement) {
  thumb.focus({ preventScroll: true, focusVisible: false })
}

function centreOf(thumb: Element) {
  const box = thumb.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

/** A thumb at an end of the track; `end` is "min" for the first one, "max" for the last. */
function atEnd(thumb: Element, end: "min" | "max") {
  return (
    thumb.getAttribute("aria-valuenow") === thumb.getAttribute(`aria-value${end}`)
  )
}

/**
 * Which thumb a pointer means that went down on the thumb `hit`. Each thumb takes a pointer in
 * a square wider than itself, so the squares of two thumbs close together overlap, and there
 * the browser gives the pointer to the later thumb, even at the centre of the other one.
 *
 * - Two discs that overlap look like one knob, and a thumb dragged over the other one swaps
 *   places with it (both bounds change). So there the move decides: a thumb that sits at its
 *   own end of the track can only go over the other one, and the other one is meant; with
 *   both free the answer waits for the first move (`{ lower, upper }`: to the right the upper
 *   thumb, to the left the lower one).
 * - Otherwise the thumb whose centre is nearest to the pointer.
 */
function thumbsFor(
  slider: HTMLElement,
  hit: HTMLElement,
  x: number,
  y: number
): HTMLElement | { lower: HTMLElement; upper: HTMLElement } {
  const thumbs = [...slider.querySelectorAll<HTMLElement>(THUMB)]
  const from = centreOf(hit)
  const width = hit.getBoundingClientRect().width
  const beside = thumbs
    .filter((thumb) => thumb !== hit)
    .sort(
      (a, b) =>
        Math.abs(centreOf(a).x - from.x) - Math.abs(centreOf(b).x - from.x)
    )[0]
  if (beside && Math.abs(centreOf(beside).x - from.x) < width) {
    const [lower, upper] =
      thumbs.indexOf(beside) < thumbs.indexOf(hit) ? [beside, hit] : [hit, beside]
    const lowerHeld = atEnd(lower, "min")
    const upperHeld = atEnd(upper, "max")
    if (lowerHeld !== upperHeld) {
      return lowerHeld ? upper : lower
    }
    return { lower, upper }
  }
  const distance = (thumb: Element) => {
    const centre = centreOf(thumb)
    return Math.hypot(centre.x - x, centre.y - y)
  }
  return thumbs.reduce(
    (nearest, thumb) => (distance(thumb) < distance(nearest) ? thumb : nearest),
    hit
  )
}

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  thumbLabels,
  thumbTexts,
  onPointerDown,
  onPointerMove,
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Root> & {
  /** The accessible name of each thumb, in order. */
  thumbLabels?: readonly string[]
  /** What each thumb's value means (`aria-valuetext`), in order. */
  thumbTexts?: readonly string[]
}) {
  const _values = React.useMemo(
    () =>
      Array.isArray(value)
        ? value
        : Array.isArray(defaultValue)
          ? defaultValue
          : [min, max],
    [value, defaultValue, min, max]
  )
  // Where a finger went down, and whether it has gone sideways since. Until it has, the
  // slider does not hear its moves: Radix follows the pointer across the whole width, so even
  // a move straight up from a thumb would change the value. Null for a pointer whose moves
  // are all the slider's (see `onPointerDown`).
  const finger = React.useRef<{ x: number; y: number; sideways: boolean } | null>(null)
  // Two thumbs under the pointer that both could be meant, until its first move says which.
  const undecided = React.useRef<{
    x: number
    lower: HTMLElement
    upper: HTMLElement
  } | null>(null)

  return (
    <SliderPrimitive.Root
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      className={cn(
        "relative flex w-full touch-none items-center select-none data-disabled:opacity-50 max-md:pointer-events-none max-md:touch-pan-y max-md:data-horizontal:py-5 data-vertical:h-full data-vertical:min-h-40 data-vertical:w-auto data-vertical:flex-col",
        className
      )}
      {...props}
      onPointerDown={(event) => {
        // A finger or a pen waits to go sideways only where an up or down move is the
        // browser's, to scroll with (`touch-pan-y`, below 768 px). From 768 px the slider
        // keeps every move (`touch-none`): waiting there would hold the thumb still under a
        // finger that drifts up or down, and then make it jump.
        const scrolls =
          getComputedStyle(event.currentTarget).touchAction !== "none"
        finger.current =
          event.pointerType !== "mouse" && scrolls
            ? { x: event.clientX, y: event.clientY, sideways: false }
            : null
        const hit =
          event.target instanceof Element
            ? event.target.closest<HTMLElement>(THUMB)
            : null
        const meant =
          hit && thumbsFor(event.currentTarget, hit, event.clientX, event.clientY)
        undecided.current = null
        if (meant instanceof HTMLElement) {
          if (meant !== hit) {
            // Radix moves the thumb that has the focus, and gives it to the one under the
            // pointer once this handler returns: right after that it goes to the one meant.
            queueMicrotask(() => take(meant))
          }
        } else if (meant) {
          undecided.current = { x: event.clientX, ...meant }
        }
        onPointerDown?.(event)
      }}
      onPointerMove={(event) => {
        const start = finger.current
        if (start && !start.sideways) {
          const across = Math.abs(event.clientX - start.x)
          const along = Math.abs(event.clientY - start.y)
          if (across > SIDEWAYS_PX && across > along) {
            start.sideways = true
          } else {
            // Radix leaves a prevented event alone.
            event.preventDefault()
          }
        }
        const pair = undecided.current
        if (pair && !event.defaultPrevented) {
          const moved = event.clientX - pair.x
          if (moved === 0) {
            event.preventDefault()
          } else {
            // Before Radix reads which thumb to move, in its own handler after this one.
            take(moved > 0 ? pair.upper : pair.lower)
            undecided.current = null
          }
        }
        onPointerMove?.(event)
      }}
    >
      <SliderPrimitive.Track
        data-slot="slider-track"
        className="relative grow overflow-hidden rounded-full bg-muted data-horizontal:h-1 data-horizontal:w-full data-vertical:h-full data-vertical:w-1"
      >
        <SliderPrimitive.Range
          data-slot="slider-range"
          className="absolute bg-primary select-none data-horizontal:h-full data-vertical:w-full"
        />
      </SliderPrimitive.Track>
      {Array.from({ length: _values.length }, (_, index) => (
        <SliderPrimitive.Thumb
          data-slot="slider-thumb"
          key={index}
          aria-label={thumbLabels?.[index]}
          aria-valuetext={thumbTexts?.[index]}
          className="relative block size-3.5 shrink-0 rounded-full border-[1.5px] border-primary bg-background transition-colors select-none after:absolute after:-inset-2 max-md:pointer-events-auto max-md:size-5 max-md:after:-inset-3.5 hover:bg-muted disabled:pointer-events-none disabled:opacity-50"
        />
      ))}
    </SliderPrimitive.Root>
  )
}

export { Slider }
