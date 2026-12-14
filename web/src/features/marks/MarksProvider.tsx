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
  /**
   * Saves a note, or takes it away with null. Resolves to whether it was saved. `stillInField`
   * is asked when the save has failed: whether the field it came from holds that text still.
   */
  saveNote: (id: string, note: string | null, stillInField?: () => boolean) => Promise<boolean>;
  /**
   * The text of a note was typed back to the note that is saved. If a save of it had failed,
   * its message goes: nothing is left to say, or to try again.
   */
  noteTakenBack: (id: string) => void;
};

const MarksContext = createContext<MarksValue | null>(null);

/** One field of the mark of one listing: what a write changes. */
const fieldKey = (patch: UserStatePatch) =>
  `${'status' in patch ? 'status' : 'note'}:${patch.property_id}`;
// One message per listing and kind: a newer one takes the place of the one before.
const notSavedKey = (patch: UserStatePatch) => `not-saved:${fieldKey(patch)}`;
const leftKey = (id: string) => `left:${id}`;
/** A change that comes from no field is the one meant for as long as it is the last. */
const always = () => true;

type Props = {
  marks: Marks;
  /** Every loaded listing: whether a listing leaves a view depends on whether it is listed. */
  byId: ReadonlyMap<string, ListingRow>;
  /** The open listing and the open location. */
  id: string | null;
  loc: string | null;
  children: ReactNode;
};

export function MarksProvider({ marks, byId, id: openId, loc, children }: Props) {
  const { mutateAsync } = useSetListingState();
  const { filters, select } = useUrlState();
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
  /** The message last shown for each key, under the name sonner knows it by. */
  const said = useRef(new Map<string, string>());
  const messages = useRef(0);
  /** The last write made of each field: an earlier one is neither said nor tried again. */
  const lastWrite = useRef(new Map<string, UserStatePatch>());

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
    function unsay(key: string) {
      const shown = said.current.get(key);
      if (shown !== undefined) {
        said.current.delete(key);
        toast.dismiss(shown);
      }
    }

    // Every message is a new one for sonner, also when it takes the place of one with the same
    // key. Sonner takes a message away 200 ms after its button is pressed, and one made under
    // the same name in that time goes with it: a "Retry" that failed again at once (no
    // connection) would say nothing.
    function say(key: string, show: (toastId: string) => void) {
      unsay(key);
      messages.current += 1;
      const toastId = `${key}#${messages.current}`;
      said.current.set(key, toastId);
      show(toastId);
    }

    function write(patch: UserStatePatch, stillInField = always): Promise<boolean> {
      const field = fieldKey(patch);
      lastWrite.current.set(field, patch);
      // What an earlier try of this field had to say is about a change this one replaces.
      unsay(notSavedKey(patch));
      return mutateAsync(patch).then(
        () => true,
        () => {
          const { property_id: id } = patch;
          // The listing this change took out of the view is back: there is nothing to undo.
          if (leftBy.current.get(id) === patch) {
            leftBy.current.delete(id);
            unsay(leftKey(id));
          }
          if (closing.current === id) {
            closing.current = null;
          }
          // Said for the last change made of the field only. After a newer one this failure
          // changes nothing on screen, and the newer one answers for itself. Nor for a note
          // its field holds no more: what was typed since is saved by the field when the
          // typing stops, or is the saved note again, and "Retry" would write a text that is
          // gone.
          if (!gone.current && lastWrite.current.get(field) === patch && stillInField()) {
            say(notSavedKey(patch), (toastId) =>
              toast.error('status' in patch ? en.marks.statusNotSaved : en.marks.noteNotSaved, {
                id: toastId,
                duration: NOT_SAVED_MS,
                action: { label: en.shell.retry, onClick: () => retry(patch, stillInField) },
              }),
            );
          }
          return false;
        },
      );
    }

    // "Retry" does again what failed: for a status that is the button pressed again, so a
    // listing that leaves the view with it gets its "Undo". Not once the field was changed
    // again: the button of a message that is leaving can still be pressed, and an earlier mark
    // or text must not go over a later one. Nor twice: what it writes is a change of its own,
    // so a second press of the same button finds the field changed.
    function retry(patch: UserStatePatch, stillInField: () => boolean) {
      if (lastWrite.current.get(fieldKey(patch)) !== patch) {
        return;
      }
      if ('status' in patch) {
        setStatus(patch.property_id, patch.status ?? null);
      } else {
        void write({ ...patch }, stillInField);
      }
    }

    function setStatus(id: string, status: UserStatus | null): boolean {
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
        say(leftKey(id), (toastId) =>
          toast(status === 'discarded' ? en.marks.discarded : en.marks.leftView, {
            id: toastId,
            duration: UNDO_MS,
            action: {
              label: en.marks.undo,
              // Like "Retry": not once the listing was marked again, or its change failed. Nor
              // twice: the button of a message that is leaving can still be pressed.
              onClick: () => {
                if (leftBy.current.get(id) === patch) {
                  leftBy.current.delete(id);
                  void write({ property_id: id, status: previous });
                }
              },
            },
          }),
        );
        if (status === 'discarded' && open) {
          closing.current = id;
        }
      } else {
        leftBy.current.delete(id);
        unsay(leftKey(id));
      }
      return leaves;
    }

    const saveNote = (id: string, note: string | null, stillInField?: () => boolean) =>
      write({ property_id: id, note }, stillInField);

    // After a save of the note failed, its text was typed back to what is saved (the editor
    // writes nothing then): the message would say that a note is not saved which is, and its
    // "Retry" would write the text that was taken back. Only while that message is the last
    // word on the note: a save on its way took it away as it started, and answers for itself.
    function noteTakenBack(id: string) {
      const note: UserStatePatch = { property_id: id, note: null };
      if (said.current.has(notSavedKey(note))) {
        lastWrite.current.delete(fieldKey(note));
        unsay(notSavedKey(note));
      }
    }

    return { setStatus, saveNote, noteTakenBack };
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
