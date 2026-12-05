import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { en } from '@/i18n/en';

/** The top row of a panel: what it shows on the left, its controls and Close on the right. */
export function PanelHeader(props: { children?: ReactNode; onClose: () => void }) {
  return (
    <div className="flex h-11 shrink-0 items-center gap-2 border-b px-4 text-sm max-md:h-14 max-md:gap-1 max-md:px-2">
      {props.children}
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={props.onClose}
        aria-label={en.shell.close}
        className="-mr-1.5 ml-auto max-md:mr-0"
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}
