import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';

/**
 * Previous and Next around "Page 2 of 12"; `short` leaves it at "2 of 12", for a narrow screen.
 * `atEnd` is the second pager of a list, under its last row: it has a name of its own, and it
 * leaves saying the new page to the first one.
 */
export function Pager(props: {
  page: number;
  pages: number;
  onPage: (page: number) => void;
  short?: boolean;
  atEnd?: boolean;
}) {
  const { page, pages, onPage, short, atEnd } = props;
  const text = short ? en.shell.pageOfShort : en.shell.pageOf;
  // `aria-disabled`, not `disabled`: the button pressed on the last page keeps the focus.
  return (
    <nav
      aria-label={atEnd ? en.shell.paginationEnd : en.shell.pagination}
      className="flex shrink-0 items-center gap-2 text-xs"
    >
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
      <span
        className="whitespace-nowrap tabular-nums text-foreground-soft"
        aria-live={atEnd ? undefined : 'polite'}
      >
        {text(formatInteger(page), formatInteger(pages))}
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
