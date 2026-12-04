import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';

/** Previous and Next around "Page 2 of 12". */
export function Pager(props: { page: number; pages: number; onPage: (page: number) => void }) {
  const { page, pages, onPage } = props;
  // `aria-disabled`, not `disabled`: the button pressed on the last page keeps the focus.
  return (
    <nav aria-label={en.shell.pagination} className="flex items-center gap-2 text-xs">
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label={en.shell.previous}
        aria-disabled={page <= 1}
        onClick={() => page > 1 && onPage(page - 1)}
      >
        <ChevronLeft aria-hidden="true" />
      </Button>
      <span className="tabular-nums text-foreground-soft" aria-live="polite">
        {en.shell.pageOf(formatInteger(page), formatInteger(pages))}
      </span>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label={en.shell.next}
        aria-disabled={page >= pages}
        onClick={() => page < pages && onPage(page + 1)}
      >
        <ChevronRight aria-hidden="true" />
      </Button>
    </nav>
  );
}
