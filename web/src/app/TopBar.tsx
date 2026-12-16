// What is around the listings on every screen: the app's name, rents or sales, the filters in
// their column (where there is room for it), and the bar at the top with the rates, the view and
// the account.
import { cn } from 'cn';
import { ChevronDown } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useApi } from '@/api';
import { type ApiErrorCode, errorCodeOf } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { Segmented } from '@/components/Segmented';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useRates } from '@/data/rates';
import { activeGroups } from '@/domain/filters';
import { focusFilterSearch } from '@/features/filters/FilterControls';
import { ExportMarksButton } from '@/features/marks/ExportMarksButton';
import { en } from '@/i18n/en';
import { formatDateShort, formatInteger, formatRate, formatTime } from '@/lib/format';
import { OPERATIONS, useUrlState } from '@/state/urlState';

/** The width of the column of the filters, in pixels (`w-76`). */
export const FILTER_COLUMN_PX = 304;

function Brand() {
  return <h1 className="text-xl font-bold tracking-tight">{en.app.name}</h1>;
}

/**
 * Rents or sales: the `op` of the URL, and each change a step of the history (`setMode` says
 * what goes along). It is there before any listing is, so a mode that does not load does not
 * keep the user from the other one.
 */
function ModeToggle({ className }: { className?: string }) {
  const { op, setMode } = useUrlState();
  return (
    // SidePanel leaves the focus here when the change closes what was open.
    <div data-mode-selector className={className}>
      <Segmented
        label={en.shell.mode}
        look="filled"
        value={op}
        options={OPERATIONS.map((value) => ({ value, label: en.shell.modes[value] }))}
        onChange={setMode}
        className="w-full"
      />
    </div>
  );
}

/**
 * The column at the left: the name, the mode, and the filters under them, which scroll.
 * `slot` is told where they go: `ListingsView` fills it, since it has the listings.
 */
export function FilterColumn({ slot }: { slot: (element: HTMLElement | null) => void }) {
  const { filters, clearFilters } = useUrlState();
  const inUse = activeGroups(filters).length;
  const column = useRef<HTMLElement>(null);
  // A window made narrower (or a page made larger) takes the column away with the field the
  // user is in: the focus goes to the button that opens the filters then, once it is there.
  useLayoutEffect(
    () => () => {
      if (column.current?.contains(document.activeElement)) {
        requestAnimationFrame(() =>
          document.querySelector<HTMLElement>('[data-filters-button]')?.focus(),
        );
      }
    },
    [],
  );
  return (
    <search
      ref={column}
      aria-label={en.filters.label}
      className="flex w-76 shrink-0 flex-col bg-sidebar"
    >
      <div className="flex h-14 shrink-0 items-center justify-between px-5">
        <Brand />
        {inUse > 0 && (
          <Button
            type="button"
            variant="link"
            onClick={() => {
              // The button goes away with the filters.
              focusFilterSearch();
              clearFilters();
            }}
            className="px-0 font-normal underline decoration-primary/40 hover:decoration-primary"
          >
            {en.filters.clearCount(formatInteger(inUse))}
          </Button>
        )}
      </div>
      <ModeToggle className="shrink-0 px-5 pb-3.5" />
      {/* Room at the top for the focus outline of the first field, which the box would cut. */}
      <div
        ref={slot}
        className="relative -mt-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1 pb-5"
      />
    </search>
  );
}

/**
 * The bar at the top. On a computer: the name and the mode when the column of the filters is
 * not there to have them, what `ListingsView` puts in `slot` (the button of the filters and
 * how many listings there are), the rates, the two views and the account. On a phone, the
 * name, the mode and the account: the rest has its place below.
 */
export function TopBar(props: {
  phone: boolean;
  /** True while the column of the filters shows, with the name and the mode. */
  column: boolean;
  /** True while an open listing covers the screen of a phone, this bar included. */
  inert: boolean;
  slot: (element: HTMLElement | null) => void;
}) {
  const { phone, column, inert, slot } = props;
  const { v, setView } = useUrlState();
  return (
    <header
      inert={inert}
      className="flex h-14 shrink-0 items-center gap-5 border-b px-5 max-lg:gap-3 max-lg:px-4 max-md:justify-between narrow:gap-1 narrow:px-3"
    >
      {!column && (
        <>
          <Brand />
          {/* It gives way on a phone 360 px wide, which has no room for the three. */}
          <ModeToggle className="w-40 shrink-0 max-lg:w-34 max-md:shrink" />
        </>
      )}
      {!phone && (
        <>
          <div ref={slot} className="flex min-w-0 flex-1 items-center gap-4" />
          <dl className="hidden shrink-0 grid-cols-[auto_auto] gap-x-2 text-xs xl:grid">
            <RateLines />
          </dl>
          <Segmented
            label={en.shell.view}
            look="tabs"
            value={v}
            options={[
              { value: 'map', label: en.shell.viewMap },
              { value: 'table', label: en.shell.viewTable },
            ]}
            onChange={setView}
            className="shrink-0"
          />
        </>
      )}
      <Account />
    </header>
  );
}

/** A name and its value, in the two columns of the list they are in. */
function Line(props: { name: string; value: string; className?: string }) {
  return (
    <div className={cn('col-span-2 grid grid-cols-subgrid tabular-nums', props.className)}>
      <dt className="text-muted-foreground">{props.name}</dt>
      <dd className="text-right font-medium">{props.value}</dd>
    </div>
  );
}

/**
 * The two rates the prices are converted with, a line each. They say the day they are of when
 * that is not today's. The lines are there before the rates arrive, so nothing moves when they
 * do.
 */
function RateLines({ className }: { className?: string }) {
  const rates = useRates().data;
  const { ufToday, ufOf, usdToday, usdOf, missing } = en.shell;
  const name = (today: string, of: (date: string) => string, date: string | null | undefined) =>
    date == null || date === rates?.today_cl ? today : of(formatDateShort(date));
  const value = (rate: number | null | undefined) => (rate == null ? missing : formatRate(rate));
  return (
    <>
      <Line
        name={name(ufToday, ufOf, rates?.uf_date)}
        value={value(rates?.uf_clp)}
        className={className}
      />
      <Line
        name={name(usdToday, usdOf, rates?.usd_date)}
        value={value(rates?.usd_clp)}
        className={className}
      />
    </>
  );
}

/**
 * Who is signed in, when the listings were last updated, the file with the user's marks, and the
 * way out; and the rates where the bar has no room for them.
 */
function Account() {
  const session = useSession();
  const updated = useRates().data?.last_sync_at;
  const api = useApi();
  const [signOutError, setSignOutError] = useState<ApiErrorCode | null>(null);

  // AuthProvider clears the cached data once the session is gone. supabase-js removes the local
  // session before it calls the server, so an error here only shows if this page is still up.
  async function handleSignOut() {
    try {
      await api.signOut();
    } catch (error) {
      setSignOutError(errorCodeOf(error));
    }
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" className="-mr-2 shrink-0 max-md:-mr-3">
          {en.shell.account}
          <ChevronDown aria-hidden="true" data-icon="inline-end" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={en.shell.account} className="w-64 gap-3 p-3">
        <p className="text-xs text-muted-foreground">
          {en.shell.signedInAs}{' '}
          <span className="block text-sm wrap-anywhere text-foreground">{session.email}</span>
        </p>
        <dl className="grid grid-cols-[1fr_auto] gap-y-1 border-y py-2.5">
          <RateLines className="xl:hidden" />
          <Line
            name={en.shell.updated}
            value={
              updated ? `${formatDateShort(updated)} ${formatTime(updated)}` : en.shell.missing
            }
          />
        </dl>
        <div className="flex flex-col gap-2">
          <ExportMarksButton />
          <Button type="button" variant="outline" onClick={handleSignOut}>
            {en.shell.signOut}
          </Button>
        </div>
        {signOutError && (
          <p role="alert" className="text-destructive">
            {en.errors[signOutError]}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
