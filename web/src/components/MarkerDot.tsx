import { cn } from 'cn';

/**
 * The marker of the selected listing, as the map draws it: copper with an ink ring. It is also
 * the app's mark, and it sits next to whatever names that point of the map in the panel. On
 * the band at the top the ring is paper (`className`), since ink would not show there.
 */
export function MarkerDot({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'size-3 shrink-0 rounded-full border-2 border-foreground bg-highlight',
        className,
      )}
    />
  );
}
