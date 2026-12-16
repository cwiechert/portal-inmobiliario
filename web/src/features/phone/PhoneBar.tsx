import type { ReactNode } from 'react';
import { Segmented } from '@/components/Segmented';
import { en } from '@/i18n/en';
import { PHONE_VIEWS, useUrlState } from '@/state/urlState';

/**
 * The line under the header of the phone layout: which of the three views shows, and after it
 * the button of the filters.
 */
export function PhoneBar({ children }: { children: ReactNode }) {
  const { phoneView, setPhoneView } = useUrlState();
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-b px-4">
      <Segmented
        label={en.phone.view}
        look="tabs"
        value={phoneView}
        options={PHONE_VIEWS.map((value) => ({ value, label: en.phone.views[value] }))}
        onChange={setPhoneView}
      />
      {children}
    </div>
  );
}
