import { onlineManager } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import { useMemo, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { useRates } from '@/data/rates';
import type { ListingRow } from '@/data/schema';
import { staleSince } from '@/domain/freshness';
import { focusCount, LoadedSoFar } from '@/features/list/resultsParts';
import { en } from '@/i18n/en';
import { formatDate, formatTime } from '@/lib/format';
import { useUrlState } from '@/state/urlState';

/** The listings of the mode on screen, asked for once more while the ones there stay. */
export type Reload = { run: () => void; running: boolean };

const subscribe = (onChange: () => void) => onlineManager.subscribe(onChange);

/**
 * A line over the results when something is wrong with all of them: there is no connection, or
 * they have not been updated for longer than a day and a half (a daily run that failed, or a
 * tab left open since then). Nothing on a normal day.
 */
export function StateNotice({ rows, reload }: { rows: readonly ListingRow[]; reload: Reload }) {
  const { op } = useUrlState();
  const rates = useRates();
  const online = useSyncExternalStore(subscribe, () => onlineManager.isOnline());
  const now = rates.data?.now_cl;
  const stale = useMemo(() => (now ? staleSince(rows, now) : null), [rows, now]);
  if (online && stale === null) {
    return null;
  }
  return (
    <div className="flex min-h-11 shrink-0 items-center gap-2.5 border-b bg-accent px-5 py-1 tabular-nums max-lg:px-4">
      <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
      <p role="status" className="min-w-0 text-sm">
        {!online && en.shell.offline}
        {online &&
          stale !== null &&
          en.shell.staleData(stale.type ?? 'any', op, formatDate(stale.at), formatTime(stale.at))}
      </p>
      {online &&
        (reload.running ? (
          <p className="text-xs text-muted-foreground">
            {en.shell.loadingListings(op)}
            <span aria-hidden="true">
              <LoadedSoFar operation={op} />
            </span>
          </p>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              // The button goes away while they load.
              focusCount();
              void rates.refetch();
              reload.run();
            }}
          >
            {en.shell.loadAgain}
          </Button>
        ))}
    </div>
  );
}
