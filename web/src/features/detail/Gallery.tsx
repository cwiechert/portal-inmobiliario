import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react';
import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useApi } from '@/api';
import { Button } from '@/components/ui/button';
import { useListingPage } from '@/data/listingPage';
import type { ListingRow } from '@/data/schema';
import { galleryIds } from '@/domain/gallery';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';
import { animationMs } from '@/lib/motion';

/** A picture's place in the strip: 4:3 and grey from the first paint, whatever arrives in it. */
const SLIDE = 'aspect-[4/3] w-full shrink-0 snap-start snap-always bg-muted';

/** Where a key takes the gallery, or null for a key that is not the gallery's. */
function keyTarget(key: string, shown: number, last: number): number | null {
  switch (key) {
    case 'ArrowLeft':
      return shown - 1;
    case 'ArrowRight':
      return shown + 1;
    case 'Home':
      return 0;
    case 'End':
      return last;
    default:
      return null;
  }
}

/**
 * The pictures of an open listing, one at a time. The cover of its card is there at once; the
 * others come with the listing's own page, which is asked for only when it was read. Until it
 * answers, and for a page that was never read, the gallery is the cover alone; when the request
 * fails it says so, with a Retry.
 *
 * The pictures sit side by side in a strip that scrolls sideways and stops at each one: a
 * finger moves it, and so do the two buttons under it and, with the focus on the strip, the
 * arrow keys, Home and End. The browser loads the picture shown and its two neighbours, large,
 * from the portal's picture server, without saying which page they are for (no referrer).
 * A new listing starts at its cover because the box it is in (`DetailPanel`) is a new one per
 * listing: anywhere else it needs a `key` with the listing's id.
 */
export function Gallery({ listing }: { listing: ListingRow }) {
  const page = useListingPage(listing);
  const ids = galleryIds(listing.cover_id, page.data?.picture_ids ?? []);
  const title = listing.title ?? listing.id;
  const [index, setIndex] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  // Where a button or a key sent the strip, until it is there.
  const goingTo = useRef<number | null>(null);
  // The width its place was last counted with.
  const width = useRef(0);
  // The failures that were there when the listing was opened: an earlier opening said them.
  const [failuresBefore] = useState(page.errorUpdateCount);
  // Whether Retry had the focus as it went.
  const retryHadFocus = useRef(false);

  const last = ids.length - 1;
  const shown = Math.max(0, Math.min(index, last));
  const many = ids.length > 1;
  // Still so while a Retry is on its way: the button that was pressed stays where it is.
  const failed =
    page.data === undefined && (page.isError || page.errorUpdateCount > failuresBefore);

  // A phone that is turned, or a window that changes its layout, gives the strip another width.
  // Its place is counted in pixels, so the browser leaves it on another picture: this puts it
  // back on the one that was shown.
  useEffect(() => {
    const box = strip.current;
    if (!box) {
      return;
    }
    const observer = new ResizeObserver(() => {
      if (width.current !== box.clientWidth) {
        width.current = box.clientWidth;
        box.scrollTo({ left: shown * box.clientWidth, behavior: 'instant' });
      }
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [shown]);

  // Retry goes away once the page is there, also when the app asked for it by itself (the tab or
  // the connection came back). React calls what this returns as the button goes, while it still
  // has the focus.
  const retryRef = useCallback(
    (button: HTMLButtonElement) => () => {
      retryHadFocus.current = document.activeElement === button;
    },
    [],
  );

  // Whoever was on Retry goes on from the pictures, or from the panel when there is nothing to
  // move.
  useEffect(() => {
    if (failed || !retryHadFocus.current) {
      return;
    }
    retryHadFocus.current = false;
    const box = strip.current;
    const target = many ? box : box?.closest<HTMLElement>('[tabindex="-1"]');
    target?.focus({ preventScroll: true });
  }, [failed, many]);

  /** Moves to a picture, for a button or a key. At an end there is nowhere to go. */
  const show = (next: number) => {
    const box = strip.current;
    const to = Math.max(0, Math.min(next, last));
    if (!box || to === shown) {
      return;
    }
    // The count and the pictures follow at once, so that a second press goes on from here and
    // Home or End ask for no picture on the way.
    goingTo.current = to;
    setIndex(to);
    box.scrollTo({
      left: to * box.clientWidth,
      behavior: animationMs() === 0 ? 'instant' : 'smooth',
    });
  };

  /** The strip moved: under a finger, or on its way to where `show` sent it. */
  const onScroll = () => {
    const box = strip.current;
    // With another width it is the browser that moved it: the observer above puts it back.
    if (!box || box.clientWidth !== width.current) {
      return;
    }
    const at = Math.round(box.scrollLeft / box.clientWidth);
    if (goingTo.current !== null) {
      if (at !== goingTo.current) {
        return;
      }
      goingTo.current = null;
    }
    setIndex(at);
  };

  /**
   * The strip came to rest, and where it rests is the picture the count is about: a move can
   * end short of where it was sent (under a finger, in a browser that lets one take the strip
   * from it).
   */
  const onScrollEnd = () => {
    goingTo.current = null;
    onScroll();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    const to = keyTarget(event.key, shown, last);
    if (to === null) {
      return;
    }
    // The key is the gallery's, at an end too: the browser does not scroll the strip or the
    // panel with it, and nothing above the gallery hears it.
    event.preventDefault();
    event.stopPropagation();
    show(to);
  };

  return (
    <div className="flex shrink-0 flex-col gap-2">
      {/* The hairline keeps a pale picture apart from the paper around it. It is a border, not
          the outline a cover has: the outline is the keyboard focus here. No scrollbar: it
          would take its height from the pictures only once there is more than one. */}
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields */}
      {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: a box that scrolls: the keyboard has to reach it and move it as a finger does, and nothing in it takes the focus */}
      <div
        ref={strip}
        role="group"
        aria-label={en.gallery.label}
        tabIndex={many ? 0 : undefined}
        onKeyDown={onKeyDown}
        // A finger on the strip leads it, wherever a button was taking it. A browser without
        // `scrollend` would not say that the move ended.
        onPointerDown={() => {
          goingTo.current = null;
        }}
        onScroll={onScroll}
        onScrollEnd={onScrollEnd}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-sm border"
      >
        {ids.length === 0 ? (
          <div
            role="img"
            aria-label={en.shell.noCover}
            className={`${SLIDE} flex items-center justify-center text-muted-foreground`}
          >
            <ImageOff aria-hidden="true" className="size-5" />
          </div>
        ) : (
          ids.map((id, place) => (
            <Slide
              key={id}
              id={id}
              alt={
                id === listing.cover_id
                  ? en.shell.coverOf(title)
                  : en.gallery.pictureOf(formatInteger(place + 1), title)
              }
              shown={place === shown}
              near={Math.abs(place - shown) <= 1}
            />
          ))
        )}
      </div>

      {/* The room of the buttons is kept from the start for a page that was read, so nothing
          under the gallery moves when it answers. `select-none`: a click past the last picture
          falls through the button to this line, and a double one would mark the title. */}
      {listing.page_read_at !== null && (
        <div className="flex h-7 items-center justify-center gap-2 select-none max-md:h-11">
          {failed && (
            <>
              <span role="alert" className="text-xs text-destructive">
                {en.gallery.restNotLoaded}
              </span>
              <Button
                ref={retryRef}
                type="button"
                variant="outline"
                size="sm"
                aria-disabled={page.isFetching}
                onClick={() => {
                  if (!page.isFetching) {
                    void page.refetch();
                  }
                }}
              >
                {en.shell.retry}
              </Button>
            </>
          )}
          {many && (
            <>
              {/* `aria-disabled`: the button pressed up to an end keeps the focus. */}
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-disabled={shown === 0}
                onClick={() => show(shown - 1)}
                aria-label={en.gallery.previous}
              >
                <ChevronLeft aria-hidden="true" />
              </Button>
              <span
                aria-live="polite"
                className="min-w-14 text-center text-xs tabular-nums text-foreground-soft"
              >
                {en.gallery.counter(formatInteger(shown + 1), formatInteger(ids.length))}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-disabled={shown === last}
                onClick={() => show(shown + 1)}
                aria-label={en.gallery.next}
              >
                <ChevronRight aria-hidden="true" />
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

type SlideProps = {
  /** The picture's id on the portal's picture server. */
  id: string;
  alt: string;
  /** The one in sight: the others are kept from a screen reader. */
  shown: boolean;
  /** In sight or next to it: only these ask for their picture. */
  near: boolean;
};

function Slide({ id, alt, shown, near }: SlideProps) {
  const api = useApi();
  const url = api.pictureUrl(id, 'large');
  const [failed, setFailed] = useState(false);

  if (url === null || failed) {
    return (
      <div
        aria-hidden={shown ? undefined : true}
        className={`${SLIDE} flex flex-col items-center justify-center gap-2 text-xs text-foreground-soft`}
      >
        <ImageOff aria-hidden="true" className="size-5 text-muted-foreground" />
        {en.gallery.notAvailable}
      </div>
    );
  }
  return (
    <div aria-hidden={shown ? undefined : true} className={SLIDE}>
      {near && (
        // biome-ignore lint/a11y/noNoninteractiveElementInteractions: onError reports a failed download, not something the user does
        <img
          src={url}
          alt={alt}
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}
