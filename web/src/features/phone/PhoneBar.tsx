import type { ReactNode } from 'react';
import { Segmented } from '@/components/Segmented';
import { en } from '@/i18n/en';
import { useUrlState } from '@/state/urlState';

/**
 * The line under the header of the phone layout: which of the two views shows, and after it the
 * button of the filters. The view is the `v` of the URL; a phone has no table, so `table` is
 * its list.
 */
export function PhoneBar({ children }: { children: ReactNode }) {
  const { v, setView } = useUrlState();
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-b px-4">
      <Segmented
        label={en.phone.view}
        look="tabs"
        value={v}
        options={[
          { value: 'map', label: en.phone.map },
          { value: 'table', label: en.phone.list },
        ]}
        onChange={setView}
      />
      {children}
    </div>
  );
}
