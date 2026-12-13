import { cn } from 'cn';
import { ImageOff } from 'lucide-react';
import { useState } from 'react';
import { useApi } from '@/api';

type Props = {
  /** The id of the cover on the portal's picture server (`cover_id`); null without a cover. */
  id: string | null;
  /** Size and shape of the box; the picture fills it. */
  className?: string;
};

/**
 * A listing's cover in a box of fixed size, so nothing moves when it arrives. The browser loads
 * it from the portal's picture server once it comes near the screen, without saying which page
 * it is for (no referrer). The box is grey until then, and shows a crossed-out picture when
 * there is none or it could not be loaded. Built from `span`s, so it can sit inside a button.
 * A screen reader gets none of it: the text next to it names the listing.
 */
export function CoverImage({ id, className }: Props) {
  const api = useApi();
  const url = id === null ? null : api.pictureUrl(id, 'small');
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  // The hairline keeps a pale picture apart from the paper around it.
  const box = cn(
    'shrink-0 overflow-hidden rounded-sm bg-muted outline-1 -outline-offset-1 outline-foreground/10',
    className,
  );

  if (url === null || url === failedUrl) {
    return (
      <span
        aria-hidden="true"
        className={cn(box, 'flex items-center justify-center text-muted-foreground')}
      >
        <ImageOff className="size-5" />
      </span>
    );
  }
  return (
    <span className={cn(box, 'block')}>
      {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: onError reports a failed download, not something the user does */}
      <img
        src={url}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover"
        onError={() => setFailedUrl(url)}
      />
    </span>
  );
}
