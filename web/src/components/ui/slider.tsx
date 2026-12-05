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
// from a thumb too (`touch-pan-y`).

/** A finger has to go this far sideways, and further than up or down, to move a thumb. */
const SIDEWAYS_PX = 4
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
  // a move straight up from a thumb would change the value.
  const finger = React.useRef<{ x: number; y: number; sideways: boolean } | null>(null)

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
        finger.current =
          event.pointerType === "mouse"
            ? null
            : { x: event.clientX, y: event.clientY, sideways: false }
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
