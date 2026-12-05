import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { ListingRow } from '@/data/schema';
import { FilterSheet } from '@/features/filters/FilterSheet';
import { en } from '@/i18n/en';
import { useUrlState, VIEWS } from '@/state/urlState';

type Props = {
  /** Every active listing, for the filters. */
  rows: readonly ListingRow[];
  /** How many listings pass the filters. */
  shown: number;
};

/**
 * The line under the header of the phone layout: which of the two views shows, and the filters.
 * The view is the `v` of the URL; a phone has no table, so `table` is its list.
 */
export function PhoneBar({ rows, shown }: Props) {
  const { v, setView } = useUrlState();
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-1">
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={0}
        aria-label={en.phone.view}
        value={v}
        onValueChange={(next) => {
          // A tap on the view already showing would leave none chosen: it changes nothing.
          const view = VIEWS.find((option) => option === next);
          if (view && view !== v) {
            setView(view);
          }
        }}
      >
        <ToggleGroupItem value="map" className="px-3.5">
          {en.phone.map}
        </ToggleGroupItem>
        <ToggleGroupItem value="table" className="px-3.5">
          {en.phone.list}
        </ToggleGroupItem>
      </ToggleGroup>
      <FilterSheet rows={rows} shown={shown} />
    </div>
  );
}
