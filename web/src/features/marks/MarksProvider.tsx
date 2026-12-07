// What the user made of the listings, for every part of the screen that shows or changes it:
// the marks themselves, and the two ways to change one. A change shows at once and is saved
// behind it (data/userState.ts); what could not be saved is said in a message with "Retry", and
// a listing that left the view on screen with its change can be brought back with "Undo".
import { createContext, type ReactNode, use, useEffect, useMemo, useRef } from 'react';
import { toast } from 'sonner';
import type { UserStatePatch } from '@/api/types';
import type { ListingRow, UserStatus } from '@/data/schema';
import { useSetListingState } from '@/data/userState';
import { inMineView, type Mark, type Marks } from '@/domain/marks';
import { en } from '@/i18n/en';
import { useUrlState } from '@/state/urlState';

/** How long "Undo" stays after a listing left the view. */
const UNDO_MS = 5_000;
/** A change that was not saved is said for longer: it needs an answer. */
const NOT_SAVED_MS = 12_000;

type MarksValue = {
  marks: Marks;
  /**
   * Makes a listing a favourite or a discarded one (one replaces the other), or neither. True
   * when the listing leaves the view on screen with it.
   */
  setStatus: (id: string, status: UserStatus | null) => boolean;
  /** Saves a note, or takes it away with null. Resolves to whether it was saved. */
  saveNote: (id: string, note: string | null) => Promise<boolean>;
};

const MarksContext = createContext<MarksValue | null>(null);

// One message per listing and kind: a newer one takes the place of the one before.
const notSavedKey = (patch: UserStatePatch) =>
  `${'status' in patch ? 'status' : 'note'}-not-saved:${patch.property_id}`;
const leftKey = (id: string) => `left:${id}`;

type Props = {
  marks: Marks;
  /** Every loaded listing: whether a listing leaves a view depends on whether it is listed. */
  byId: ReadonlyMap<string, ListingRow>;
  children: ReactNode;
};

export function MarksProvider({ marks, byId, children }: Props) {
  const { mutateAsync } = useSetListingState();
  const { id: openId, loc, filters, select } = useUrlState();
  // What the two functions read when they are called. They stay the same functions, so a row
  // is drawn again only when the marks change.
  const latest = useRef({ marks, byId, mine: filters.mine, openId, loc, select });
  latest.current = { marks, byId, mine: filters.mine, openId, loc, select };
  /** The change that took each listing out of the view, while its "Undo" may still show. */
  const leftBy = useRef(new Map<string, UserStatePatch>());
  /** The listing whose panel closes once its discard shows. */
  const closing = useRef<string | null>(null);
  /** True once this is off the screen: what a late answer has to say then has no reader. */
  const gone = useRef(false);

  // The messages belong to this view of the listings. Without it (the session ended) they must
  // neither stay, nor come back at the next sign-in with buttons that still write.
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      toast.dismiss();
    };
  }, []);

  // The panel of a listing that was discarded from it closes, on the building's list when it
  // was opened from there. After the list shows the change, not before: the keyboard goes back
  // to the row that took the place of the discarded one (SidePanel), which the list must know.
  useEffect(() => {
    const id = closing.current;
    if (id === null || marks.get(id)?.status !== 'discarded') {
      return;
    }
    closing.current = null;
    const now = latest.current;
    if (now.openId === id) {
      now.select(now.loc !== null ? { id: null, loc: now.loc } : { id: null, loc: null });
    }
  }, [marks]);

  const actions = useMemo(() => {
    const write = (patch: UserStatePatch): Promise<boolean> =>
      mutateAsync(patch).then(
        () => {
          toast.dismiss(notSavedKey(patch));
          return true;
        },
        () => {
          const { property_id: id } = patch;
          // The listing this change took out of the view is back: there is nothing to undo.
          if (leftBy.current.get(id) === patch) {
            leftBy.current.delete(id);
            toast.dismiss(leftKey(id));
          }
          if (closing.current === id) {
            closing.current = null;
          }
          if (!gone.current) {
            toast.error('status' in patch ? en.marks.statusNotSaved : en.marks.noteNotSaved, {
              id: notSavedKey(patch),
              duration: NOT_SAVED_MS,
              action: { label: en.shell.retry, onClick: () => void write(patch) },
            });
          }
          return false;
        },
      );

    const setStatus = (id: string, status: UserStatus | null): boolean => {
      const now = latest.current;
      const before: Mark | undefined = now.marks.get(id);
      const row = now.byId.get(id);
      const after: Mark = { status, note: before?.note ?? null };
      const leaves =
        row !== undefined && inMineView(row, before, now.mine) && !inMineView(row, after, now.mine);
      const patch: UserStatePatch = { property_id: id, status };
      void write(patch);

      // A listing that leaves the view with this change can be brought back for a moment. Not
      // when its panel shows it and stays: the button just pressed is still there. A discard
      // closes that panel, so it always says so.
      const open = now.openId === id;
      if (leaves && (status === 'discarded' || !open)) {
        const previous = before?.status ?? null;
        leftBy.current.set(id, patch);
        toast(status === 'discarded' ? en.marks.discarded : en.marks.leftView, {
          id: leftKey(id),
          duration: UNDO_MS,
          action: {
            label: en.marks.undo,
            onClick: () => void write({ property_id: id, status: previous }),
          },
        });
        if (status === 'discarded' && open) {
          closing.current = id;
        }
      } else {
        leftBy.current.delete(id);
        toast.dismiss(leftKey(id));
      }
      return leaves;
    };

    const saveNote = (id: string, note: string | null) => write({ property_id: id, note });

    return { setStatus, saveNote };
  }, [mutateAsync]);

  const value = useMemo(() => ({ marks, ...actions }), [marks, actions]);
  return <MarksContext value={value}>{children}</MarksContext>;
}

export function useMarks(): MarksValue {
  const value = use(MarksContext);
  if (!value) {
    throw new Error('useMarks needs a MarksProvider above it');
  }
  return value;
}

/** The mark of one listing; undefined when it has none. */
export function useMark(id: string): Mark | undefined {
  return useMarks().marks.get(id);
}
