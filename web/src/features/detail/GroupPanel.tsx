import { HeatDot } from '@/components/HeatDot';
import type { ListingRow } from '@/data/schema';
import { medianPerM2 } from '@/domain/locations';
import { ListingCard } from '@/features/list/ListingCard';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';
import { useHasActiveRow } from '@/state/uiStore';
import { useUrlState } from '@/state/urlState';
import { PanelHeader } from './PanelHeader';

type Props = {
  /** The location key in the URL (`?loc=`). */
  locKey: string;
  /** Its listings that match the filters, in the order to show them. */
  members: readonly ListingRow[];
  /** How many active listings the location has, whatever the filters. */
  activeHere: number;
};

/** The listings that share one point of the map, usually the flats of one building. */
export function GroupPanel({ locKey, members, activeHere }: Props) {
  const { select } = useUrlState();
  const keyboardHere = useHasActiveRow(members);
  const filteredOut = activeHere - members.length;
  return (
    <>
      <PanelHeader onClose={() => select({ id: null, loc: null })}>
        {/* On a phone the header has less room at its sides, for the buttons of a listing. */}
        <div className="flex min-w-0 items-center gap-2 max-md:pl-2">
          <HeatDot
            perM2={medianPerM2(members)}
            listed={members.some((member) => member.delisted_at === null)}
            marker
          />
          <h2 className="truncate text-md font-semibold tracking-tight tabular-nums">
            {en.panel.listingsHere(formatInteger(members.length))}
          </h2>
        </div>
      </PanelHeader>
      {members.length === 0 ? (
        <p className="px-4 py-3 text-sm text-muted-foreground">
          {filteredOut > 0
            ? en.panel.noneMatchHere(formatInteger(filteredOut))
            : en.panel.noLocation}
        </p>
      ) : (
        <ul data-rows className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {members.map((member, index) => (
            <ListingCard
              key={member.id}
              listing={member}
              firstTabStop={index === 0 && !keyboardHere}
              onOpen={(id) => select({ id, loc: locKey })}
            />
          ))}
          {filteredOut > 0 && (
            <li className="px-4 py-2.5 text-xs tabular-nums text-muted-foreground">
              {en.panel.moreHere(formatInteger(filteredOut))}
            </li>
          )}
        </ul>
      )}
    </>
  );
}
