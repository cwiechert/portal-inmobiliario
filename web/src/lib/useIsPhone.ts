// The phone layout (design 5.5, amendment 17): below 768 px the app shows one thing at a time.
import { useSyncExternalStore } from 'react';

/** The same limit as Tailwind's `md:`; the styles say `max-md:` for it. */
const PHONE = '(width < 48rem)';

function subscribe(onChange: () => void) {
  const query = window.matchMedia(PHONE);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** True while the window is narrower than 768 px. Styles follow the same limit on their own. */
export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(PHONE).matches);
}
