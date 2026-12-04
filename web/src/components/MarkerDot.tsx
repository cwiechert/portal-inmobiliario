/**
 * The marker of the selected listing, as the map draws it: copper with an ink ring. It is also
 * the app's mark, and it sits next to whatever names that point of the map in the panel.
 */
export function MarkerDot() {
  return (
    <span
      aria-hidden="true"
      className="size-3 shrink-0 rounded-full border-2 border-foreground bg-highlight"
    />
  );
}
