import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { usePriceHistory } from '@/data/priceHistory';
import type { ListingRow, Operation } from '@/data/schema';
import { formatPublished } from '@/domain/price';
import { type PriceStep, priceSteps, stepLine } from '@/domain/priceHistory';
import { en } from '@/i18n/en';
import { formatDate, formatDateShort, formatPct } from '@/lib/format';

const words = en.listing.history;

/**
 * The prices a listing has had: a line of how they moved, and each with its date and its
 * change, newest first. Nothing for a listing whose price never changed (`Facts` says since
 * when), nor for a project, whose price is the lowest of its homes. How many lines there are is
 * known before they come, so what is under them does not move.
 */
export function PriceHistory({ listing }: { listing: ListingRow }) {
  const history = usePriceHistory(listing);
  const heading = useRef<HTMLHeadingElement>(null);
  const { operation, is_project, price_change_count: changes } = listing;
  if (is_project || changes === 0) {
    return null;
  }
  const steps = history.data ? priceSteps(history.data, operation) : null;
  const end = listing.last_seen_at ?? listing.price_changed_at ?? listing.first_seen_at;
  const line = steps === null ? null : stepLine(steps, end);
  // Without a connection a reading waits for one, and says nothing.
  const failed = steps === null && (history.isError || history.fetchStatus === 'paused');

  return (
    <div className="flex flex-col gap-1.5">
      <h3
        ref={heading}
        tabIndex={-1}
        className="self-start rounded-sm font-semibold tracking-tight"
      >
        {words.title}
      </h3>
      {operation === 'rent' && <p className="text-xs text-muted-foreground">{words.rentNote}</p>}
      {(steps === null || line !== null) && (
        <div className="flex h-19 flex-col justify-between">
          {failed && (
            <p role="alert" className="flex items-baseline gap-2 text-muted-foreground">
              {words.notLoaded}
              <Button
                type="button"
                variant="link"
                size="xs"
                onClick={() => {
                  // The button goes away as it is asked for again.
                  heading.current?.focus({ preventScroll: true });
                  void history.refetch();
                }}
                className="h-auto px-0 underline max-md:min-h-11 max-md:min-w-11"
              >
                {en.shell.retry}
              </Button>
            </p>
          )}
          {steps === null && !failed && (
            <p role="status" className="text-muted-foreground">
              {words.loading}
            </p>
          )}
          {steps !== null && line !== null && (
            <>
              {/* What it shows is in the lines under it, in figures. */}
              <svg
                aria-hidden="true"
                data-price-line
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="mt-1 h-12 w-full overflow-visible"
              >
                <path
                  d={line}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              <p
                aria-hidden="true"
                className="flex justify-between text-xs text-muted-foreground tabular-nums"
              >
                <span>{formatDateShort(steps[0]?.at ?? end)}</span>
                <span>{formatDateShort(end)}</span>
              </p>
            </>
          )}
        </div>
      )}
      <ol
        aria-label={words.title}
        className="flex flex-col border-y tabular-nums [&>li+li]:border-t"
      >
        {steps === null
          ? Array.from({ length: changes + 1 }, (_, place) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: they are all the same, and empty
              <li key={place} aria-hidden="true" className="py-1.5">
                &nbsp;
              </li>
            ))
          : [...steps]
              .reverse()
              .map((step) => <Step key={step.at} step={step} operation={operation} />)}
      </ol>
    </div>
  );
}

function Step({ step, operation }: { step: PriceStep; operation: Operation }) {
  return (
    <li className="flex items-baseline gap-3 py-1.5">
      <span className="text-muted-foreground">{formatDate(step.at)}</span>
      <span className="ml-auto text-xs text-muted-foreground">{changeText(step)}</span>
      <span className="font-medium">{formatPublished(step.price, step.currency, operation)}</span>
    </li>
  );
}

/** `Down 5,3 %`; what the first price is, and one that only changed its currency. */
function changeText({ change, amount }: PriceStep): string | null {
  if (change === null) {
    return amount === null ? null : words.firstSeen;
  }
  if (Math.abs(change) < 0.05) {
    return words.sameValue;
  }
  return words.moved(formatPct(Math.abs(change)), change > 0);
}
