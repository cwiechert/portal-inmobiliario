import { cn } from 'cn';
import { ExternalLink } from 'lucide-react';
import { en } from '@/i18n/en';

/** A link to another site, which opens in a tab of its own and says so. */
export function NewTabLink(props: { href: string; children: string; className?: string }) {
  return (
    <a
      href={props.href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        'inline-flex items-center gap-1 rounded-sm font-medium text-primary underline decoration-primary/40 underline-offset-[3px] hover:decoration-primary max-md:min-h-11',
        props.className,
      )}
    >
      {props.children}
      <ExternalLink aria-hidden="true" className="size-3" />
      <span className="sr-only">{en.panel.newTab}</span>
    </a>
  );
}
