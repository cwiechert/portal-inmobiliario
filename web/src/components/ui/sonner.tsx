import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon } from "lucide-react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

// From the shadcn registry, then adapted. The app has one theme, so there is no `next-themes`.
// A message is a slip of paper over the screen: the app's one shadow (`shadow-overlay`), and
// its button in ink like every other primary one. Sonner's own stylesheet is not in a
// layer, so the classes that change it carry `!`. Below 768 px the button is 44 px high.
// `pointer-events-auto`: an open sheet or list of options (Radix) takes the pointer away from
// the rest of the page, and a message lies over it with a button that must still work.
// A caller's `style` adds to the variables set here (Sonner's `--width`, for one).
const Toaster = ({ style, ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      className="toaster group pointer-events-auto"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4 text-destructive" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
          ...style,
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "shadow-overlay! border-transparent! py-3! max-md:py-2!",
          actionButton:
            "h-7! rounded-md! bg-primary! px-2.5! text-xs! font-medium! text-primary-foreground! max-md:h-11! max-md:px-4! max-md:text-sm!",
        },
      }}
      {...props}
    />
  )
}

export { Toaster, type ToasterProps }
