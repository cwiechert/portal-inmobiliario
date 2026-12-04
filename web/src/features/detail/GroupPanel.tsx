import { MarkerDot } from '@/components/MarkerDot';
import type { ListingRow } from '@/data/schema';
import { ListingCard } from '@/features/list/ListingCard';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';
import { useHasActiveRow } from '@/state/uiStore';
import { useUrlState } from '@/state/urlState';
import { PanelHeader } from './PanelHeader';

type Props = {
  /** The location key in the URL (`?loc=`). */
  locKey: string;
  /** Its active listings, in the order to show them. */
  members: readonly ListingRow[];
};

/** The listings that share one point of the map, usually the flats of one building. */
export function GroupPanel({ locKey, members }: Props) {
  const { select } = useUrlState();
  const activeHere = useHasActiveRow(members);
  return (
    <>
      <PanelHeader onClose={() => select({ id: null, loc: null })}>
        <MarkerDot />
        <h2 className="text-md font-semibold tracking-tight tabular-nums">
          {en.panel.listingsHere(formatInteger(members.length))}
        </h2>
      </PanelHeader>
      {members.length === 0 ? (
        <p className="px-4 py-3 text-sm text-muted-foreground">{en.panel.noLocation}</p>
      ) : (
        <ul data-rows className="min-h-0 flex-1 md:overflow-y-auto">
          {members.map((member, index) => (
            <ListingCard
              key={member.id}
              listing={member}
              firstTabStop={index === 0 && !activeHere}
              onOpen={(id) => select({ id, loc: locKey })}
            />
          ))}
        </ul>
      )}
    </>
  );
}
