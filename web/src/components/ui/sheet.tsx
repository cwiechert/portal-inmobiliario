import * as React from "react"
import { cn } from "cn"
import { Dialog as SheetPrimitive } from "radix-ui"

// From the shadcn registry, then adapted to the app's direction (design amendment 25) and cut
// down to what the filters use: on a phone a sheet that comes up from the bottom and covers the
// screen (amendment 17); from 768 px one over the left side of the page, with the app's one
// shadow, and the page in sight next to it (amendment 25); or, with `side="full"`, one over the
// whole page (the comparison). It has no close button of its own: the caller places one, with
// its label from i18n/en.ts. A message ("Undo", "Retry") lies over any of them: its button is
// not a way out.
function Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

function SheetTrigger({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetClose({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

function SheetContent({
  className,
  children,
  side = "left",
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & {
  side?: "left" | "full"
}) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          "fixed inset-0 z-50 flex flex-col bg-popover text-sm text-popover-foreground duration-200 ease-in-out data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 max-md:data-open:slide-in-from-bottom-10 max-md:data-closed:slide-out-to-bottom-10",
          side === "left" &&
            "md:right-auto md:w-85 md:shadow-overlay md:data-open:slide-in-from-left-10 md:data-closed:slide-out-to-left-10",
          className
        )}
        onInteractOutside={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest("[data-sonner-toaster]")
          ) {
            event.preventDefault()
          }
        }}
        {...props}
      >
        {children}
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  )
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("text-md font-semibold tracking-tight", className)}
      {...props}
    />
  )
}

export { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger }
