import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { en } from '@/i18n/en';

/**
 * A button that cannot be used right now keeps the keyboard focus (`aria-disabled`, with the
 * click ignored by its handler): a `disabled` button would drop the focus it holds.
 */
export const iconButton =
  'inline-flex size-8 items-center justify-center rounded-md border hover:bg-accent aria-disabled:opacity-50 aria-disabled:hover:bg-transparent';

/** The top row of a panel: what it shows on the left, its controls and Close on the right. */
export function PanelHeader(props: { children?: ReactNode; onClose: () => void }) {
  return (
    <div className="flex items-center gap-2 border-b px-4 py-2 text-sm">
      {props.children}
      <button
        type="button"
        onClick={props.onClose}
        aria-label={en.shell.close}
        className={`${iconButton} ml-auto`}
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
