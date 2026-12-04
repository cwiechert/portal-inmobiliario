import { cn } from 'cn';
import { ImageOff } from 'lucide-react';
import { useState } from 'react';
import { useCoverUrl } from '@/data/coverUrls';
import { en } from '@/i18n/en';

type Props = {
  /** Storage path of the cover (`cover_path`), or null when the listing has none. */
  path: string | null;
  /** Empty when the picture only decorates text that already names the listing. */
  alt: string;
  /** Size and shape of the box; the picture fills it. */
  className?: string;
  /** For pictures in a long list: the browser fetches them as they come near the screen. */
  lazy?: boolean;
};

/**
 * A listing's cover in a box of fixed size, so nothing moves when it arrives. Shows a grey box
 * while the URL is being signed, and a crossed-out picture when there is none or it could not
 * be loaded. Built from `span`s, so it can sit inside a button.
 */
export function CoverImage({ path, alt, className, lazy = false }: Props) {
  const cover = useCoverUrl(path);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  // The hairline keeps a pale picture apart from the paper around it.
  const box = cn(
    'shrink-0 overflow-hidden rounded-sm bg-muted outline-1 -outline-offset-1 outline-foreground/10',
    className,
  );

  if (cover.pending) {
    return <span aria-hidden="true" className={cn(box, 'block')} />;
  }
  if (cover.url === null || cover.url === failedUrl) {
    const empty = cn(box, 'flex items-center justify-center text-muted-foreground');
    const icon = <ImageOff aria-hidden="true" className="size-5" />;
    return alt === '' ? (
      <span aria-hidden="true" className={empty}>
        {icon}
      </span>
    ) : (
      <span role="img" aria-label={en.shell.noCover} className={empty}>
        {icon}
      </span>
    );
  }
  const { url } = cover;
  return (
    <span className={cn(box, 'block')}>
      {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: onError reports a failed download, not something the user does */}
      <img
        src={url}
        alt={alt}
        loading={lazy ? 'lazy' : undefined}
        decoding="async"
        className="h-full w-full object-cover"
        onError={() => {
          // An expired or revoked URL: ask for a new one. If that one fails too, the box stays.
          setFailedUrl(url);
          cover.renew();
        }}
      />
    </span>
  );
}
