// What the signed-in user made of the listings: a favourite or a discarded one, and a note
// (design 4.10). Read once and kept; every change shows at once and is saved behind it.
import {
  mutationOptions,
  type Query,
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useApi } from '@/api';
import { fetchAllPages } from '@/api/paging';
import { type Api, ApiError, type UserStatePatch } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { parseRows, type UserListingState, UserListingStateSchema } from './schema';

/** The user's marks by listing id. */
export type UserStateMap = ReadonlyMap<string, UserListingState>;

export function userStateKey(userId: string) {
  return ['user-state', userId] as const;
}

/** Every write of a mark carries this key, so the ones still on their way can be counted. */
const WRITE_KEY = ['user-state', 'write'] as const;

function rowKey(row: unknown): string {
  const id =
    typeof row === 'object' && row !== null
      ? (row as { property_id?: unknown }).property_id
      : undefined;
  if (typeof id !== 'string') {
    throw new ApiError('unknown', 'A row of the marks arrived without a listing id');
  }
  return id;
}

function userStateQuery(api: Api, userId: string, queryClient: QueryClient) {
  return queryOptions({
    queryKey: userStateKey(userId),
    queryFn: async (): Promise<UserStateMap> => {
      const rows = await fetchAllPages(
        (afterId, limit) => api.fetchUserStatePage(afterId, limit),
        rowKey,
      );
      const marks = parseRows(UserListingStateSchema, rows).rows;
      return new Map(marks.map((mark) => [mark.property_id, mark]));
    },
    // Only this app changes the marks, so what was read stays good. The same account on
    // another device may have changed them: they are read again when the window gets the focus
    // back. Not while a write of this one is on its way: the answer could be from before it,
    // and would undo on screen what was just done.
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: () =>
      queryClient.isMutating({ mutationKey: WRITE_KEY }) === 0 ? 'always' : false,
  });
}

/** Every mark of the user. `data` is undefined until they are read. */
export function useUserState() {
  const api = useApi();
  const { userId } = useSession();
  const queryClient = useQueryClient();
  return useQuery(userStateQuery(api, userId, queryClient));
}

/** The marks with one field of one listing changed. The map given stays as it is. */
export function applyUserStatePatch(
  marks: UserStateMap,
  patch: UserStatePatch,
): Map<string, UserListingState> {
  const next = new Map(marks);
  const { property_id } = patch;
  const before = marks.get(property_id) ?? { property_id, status: null, note: null };
  next.set(property_id, { ...before, ...patch });
  return next;
}

/** The value the field of a patch has in `marks`, as a patch that would write it back. */
export function patchBefore(marks: UserStateMap, patch: UserStatePatch): UserStatePatch {
  const { property_id } = patch;
  const before = marks.get(property_id);
  return 'status' in patch
    ? { property_id, status: before?.status ?? null }
    : { property_id, note: before?.note ?? null };
}

/**
 * The writes of one field of one listing that are not answered yet, and what the server holds
 * for that field as far as this app knows. The screen shows a change at once, so by the time a
 * write fails, "what the field was before it" may be a change that was never saved: the field
 * goes back to what the server holds instead.
 */
type Unanswered = { held: UserStatePatch; count: number };
export type WriteLedger = Map<string, Unanswered>;

function fieldOf(patch: UserStatePatch): string {
  return `${'status' in patch ? 'status' : 'note'}:${patch.property_id}`;
}

/**
 * A write starts: the marks with its change shown. The first write of a field to be on its way
 * remembers what the field held, which is what the server holds.
 */
export function startWrite(
  ledger: WriteLedger,
  marks: UserStateMap,
  patch: UserStatePatch,
): UserStateMap {
  const field = fieldOf(patch);
  const unanswered = ledger.get(field);
  ledger.set(field, {
    held: unanswered?.held ?? patchBefore(marks, patch),
    count: (unanswered?.count ?? 0) + 1,
  });
  return applyUserStatePatch(marks, patch);
}

/**
 * A write was answered; the writes are answered in the order they were made. While a later
 * write of the same field is on its way the screen shows that one, and stays as it is. After
 * the last one, a write that was not saved takes its field back to what the server holds. The
 * map given is returned when nothing changes.
 */
export function endWrite(
  ledger: WriteLedger,
  marks: UserStateMap,
  patch: UserStatePatch,
  saved: boolean,
): UserStateMap {
  const field = fieldOf(patch);
  const unanswered = ledger.get(field);
  if (!unanswered) {
    return marks;
  }
  const held = saved ? patch : unanswered.held;
  if (unanswered.count > 1) {
    ledger.set(field, { held, count: unanswered.count - 1 });
    return marks;
  }
  ledger.delete(field);
  const shown = patchBefore(marks, held);
  const same =
    'status' in held && 'status' in shown
      ? held.status === shown.status
      : 'note' in held && 'note' in shown && held.note === shown.note;
  return same ? marks : applyUserStatePatch(marks, held);
}

/** The marks as the cache holds them: one of these per reading of them, that is, per session. */
type MarksQuery = Query<UserStateMap>;

// One ledger per reading of the marks. It outlives the component that started a write, and
// goes with the marks when the data of the session is cleared: the writes that were still
// waiting their turn then are dropped with them, and are never answered.
const ledgers = new WeakMap<MarksQuery, WriteLedger>();

function ledgerOf(shownOn: MarksQuery): WriteLedger {
  const ledger = ledgers.get(shownOn) ?? new Map();
  ledgers.set(shownOn, ledger);
  return ledger;
}

/** The write behind `useSetListingState`, on its own so that it can be tested with a cache. */
export function setListingStateMutation(api: Api, userId: string, queryClient: QueryClient) {
  const key = userStateKey(userId);
  const marksQuery = () =>
    queryClient.getQueryCache().find<UserStateMap>({ queryKey: key, exact: true });

  const answered = (shownOn: MarksQuery, patch: UserStatePatch, saved: boolean) => {
    // The marks the change was shown on may be gone by now, or be others (the session ended,
    // and another may have begun): their ledger is settled all the same, and nothing is drawn.
    const marks = marksQuery() === shownOn ? shownOn.state.data : undefined;
    const next = endWrite(ledgerOf(shownOn), marks ?? new Map(), patch, saved);
    if (marks && next !== marks) {
      queryClient.setQueryData<UserStateMap>(key, next);
    }
  };

  return mutationOptions({
    mutationKey: WRITE_KEY,
    scope: { id: 'user-state' },
    mutationFn: (patch: UserStatePatch) => api.upsertUserState(patch),
    onMutate: async (patch) => {
      // A reading still on its way would bring the marks from before this change.
      await queryClient.cancelQueries({ queryKey: key });
      const shownOn = marksQuery();
      const marks = shownOn?.state.data;
      // No marks to show the change on: the session ended and its data went with it (a note is
      // saved as its field goes). Making a list here would pass for the user's marks, all of
      // them, at the next sign-in.
      if (!shownOn || !marks) {
        return null;
      }
      queryClient.setQueryData<UserStateMap>(key, startWrite(ledgerOf(shownOn), marks, patch));
      return shownOn;
    },
    onSuccess: (_data, patch, shownOn) => {
      if (shownOn) {
        answered(shownOn, patch, true);
      }
    },
    onError: (_error, patch, shownOn) => {
      if (shownOn) {
        answered(shownOn, patch, false);
      }
    },
    // No reading after a write that went well: the screen already shows it.
  });
}

/**
 * Saves one field of the mark of a listing. The change shows at once; if it cannot be saved it
 * is taken back, and the promise of `mutateAsync` fails. The writes go out one at a time, in
 * the order they were made.
 */
export function useSetListingState() {
  const api = useApi();
  const { userId } = useSession();
  const queryClient = useQueryClient();
  return useMutation(setListingStateMutation(api, userId, queryClient));
}
