import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';

/** Previous and Next around "Page 2 of 12". */
export function Pager(props: { page: number; pages: number; onPage: (page: number) => void }) {
  const { page, pages, onPage } = props;
  // `aria-disabled`, not `disabled`: the button pressed on the last page keeps the focus.
  const button =
    'rounded-md border px-3 py-1.5 font-medium hover:bg-accent aria-disabled:opacity-50 aria-disabled:hover:bg-transparent';
  return (
    <nav aria-label={en.shell.pagination} className="flex items-center gap-3 text-sm">
      <button
        type="button"
        aria-disabled={page <= 1}
        onClick={() => page > 1 && onPage(page - 1)}
        className={button}
      >
        {en.shell.previous}
      </button>
      <span className="tabular-nums" aria-live="polite">
        {en.shell.pageOf(formatInteger(page), formatInteger(pages))}
      </span>
      <button
        type="button"
        aria-disabled={page >= pages}
        onClick={() => page < pages && onPage(page + 1)}
        className={button}
      >
        {en.shell.next}
      </button>
    </nav>
  );
}
