import { Button } from '@/components/ui/button';
import { en } from '@/i18n/en';

/** Where it leads, the first of these that is there: what is open, the results, their count. */
const PLACES = [
  'main section[tabindex="-1"]',
  '[data-row][tabindex="0"]',
  '[data-see-list]',
  '[data-results-count]',
];

function focusListings() {
  for (const place of PLACES) {
    const target = [...document.querySelectorAll<HTMLElement>(place)].find(
      // Not what is hidden: the list behind the analysis or under an open listing.
      (element) =>
        element.checkVisibility({ visibilityProperty: true }) && !element.closest('[inert]'),
    );
    if (target) {
      target.focus();
      return;
    }
  }
}

/**
 * The first thing the Tab key reaches, and only then in sight: past the filters and the map to
 * the listings. A button and not a link, whose `#` would stay in the address.
 */
export function SkipLink({ inert }: { inert: boolean }) {
  return (
    <Button
      type="button"
      inert={inert}
      onClick={focusListings}
      className="fixed top-2 left-2 z-50 not-focus:sr-only"
    >
      {en.shell.skip}
    </Button>
  );
}
