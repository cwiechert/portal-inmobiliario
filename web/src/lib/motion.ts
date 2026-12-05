/** How long a move of the map takes: none at all for whoever asked for less motion. */
export function animationMs(): number {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400;
}
