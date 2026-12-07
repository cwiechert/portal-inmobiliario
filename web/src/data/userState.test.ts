import { MutationObserver, QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import type { Api, UserStatePatch } from '@/api/types';
import {
  applyUserStatePatch,
  endWrite,
  patchBefore,
  setListingStateMutation,
  startWrite,
  type UserStateMap,
  userStateKey,
  type WriteLedger,
} from './userState';

const marks: UserStateMap = new Map([
  ['A', { property_id: 'A', status: 'favorite', note: 'Visit on Saturday' }],
  ['B', { property_id: 'B', status: null, note: null }],
]);

describe('applyUserStatePatch', () => {
  it('changes the one field and keeps the other', () => {
    const next = applyUserStatePatch(marks, { property_id: 'A', status: 'discarded' });
    expect(next.get('A')).toEqual({
      property_id: 'A',
      status: 'discarded',
      note: 'Visit on Saturday',
    });
    const noted = applyUserStatePatch(next, { property_id: 'A', note: null });
    expect(noted.get('A')).toEqual({ property_id: 'A', status: 'discarded', note: null });
  });

  it('makes the mark of a listing that had none', () => {
    const next = applyUserStatePatch(marks, { property_id: 'C', note: 'Call first' });
    expect(next.get('C')).toEqual({ property_id: 'C', status: null, note: 'Call first' });
  });

  it('leaves the map it was given, and the other marks, as they were', () => {
    const next = applyUserStatePatch(marks, { property_id: 'A', status: null });
    expect(next).not.toBe(marks);
    expect(marks.get('A')?.status).toBe('favorite');
    expect(next.get('B')).toBe(marks.get('B'));
  });
});

describe('patchBefore', () => {
  it('is the same field with the value it has now', () => {
    expect(patchBefore(marks, { property_id: 'A', status: null })).toEqual({
      property_id: 'A',
      status: 'favorite',
    });
    expect(patchBefore(marks, { property_id: 'A', note: 'x' })).toEqual({
      property_id: 'A',
      note: 'Visit on Saturday',
    });
    expect(patchBefore(marks, { property_id: 'C', status: 'favorite' })).toEqual({
      property_id: 'C',
      status: null,
    });
    expect(patchBefore(marks, { property_id: 'C', note: 'x' })).toEqual({
      property_id: 'C',
      note: null,
    });
  });
});

describe('the writes of a field, and what the server holds', () => {
  const favourite: UserStatePatch = { property_id: 'B', status: 'favorite' };
  const discarded: UserStatePatch = { property_id: 'B', status: 'discarded' };
  const none: UserStatePatch = { property_id: 'B', status: null };

  /** The writes started in this order, then answered in it: what the screen shows at the end. */
  function run(writes: [UserStatePatch, saved: boolean][], from: UserStateMap = marks) {
    const ledger: WriteLedger = new Map();
    let shown = from;
    for (const [patch] of writes) {
      shown = startWrite(ledger, shown, patch);
    }
    for (const [patch, saved] of writes) {
      shown = endWrite(ledger, shown, patch, saved);
    }
    return { shown, ledger };
  }

  it('shows a change at once, and takes back one that was not saved', () => {
    const ledger: WriteLedger = new Map();
    const changed = startWrite(ledger, marks, discarded);
    expect(changed.get('B')?.status).toBe('discarded');
    expect(marks.get('B')?.status).toBeNull();

    const back = endWrite(ledger, changed, discarded, false);
    expect(back.get('B')).toEqual(marks.get('B'));
    expect(ledger.size).toBe(0);
  });

  it('keeps a change that was saved, and the map it is in', () => {
    const ledger: WriteLedger = new Map();
    const changed = startWrite(ledger, marks, favourite);
    expect(endWrite(ledger, changed, favourite, true)).toBe(changed);
    expect(ledger.size).toBe(0);
  });

  it('after two changes that were not saved, shows what the server holds', () => {
    // Taking the second one back to "what it was before" would leave the first on screen.
    const { shown, ledger } = run([
      [favourite, false],
      [discarded, false],
    ]);
    expect(shown.get('B')?.status).toBeNull();
    expect(ledger.size).toBe(0);
  });

  it('leaves a later change alone when an earlier one was not saved', () => {
    const { shown } = run([
      [favourite, false],
      [none, true],
      [favourite, true],
    ]);
    expect(shown.get('B')?.status).toBe('favorite');

    const ledger: WriteLedger = new Map();
    const first = startWrite(ledger, marks, favourite);
    const second = startWrite(ledger, first, discarded);
    // The first answer comes while the second write is still on its way.
    expect(endWrite(ledger, second, favourite, false)).toBe(second);
  });

  it('goes back to the last change that was saved, not to the start', () => {
    const { shown } = run([
      [favourite, true],
      [discarded, false],
    ]);
    expect(shown.get('B')?.status).toBe('favorite');
  });

  it('takes a note back the same way, and leaves the status alone', () => {
    const typed: UserStatePatch = { property_id: 'A', note: 'Visit on Saturday. Call first' };
    const more: UserStatePatch = { property_id: 'A', note: 'Visit on Saturday. Call first, 9 am' };
    const ledger: WriteLedger = new Map();
    let shown = startWrite(ledger, marks, typed);
    shown = startWrite(ledger, shown, more);
    // The status changes meanwhile and is saved: another field, with a count of its own.
    shown = startWrite(ledger, shown, { property_id: 'A', status: 'discarded' });
    shown = endWrite(ledger, shown, typed, false);
    shown = endWrite(ledger, shown, more, false);
    shown = endWrite(ledger, shown, { property_id: 'A', status: 'discarded' }, true);
    expect(shown.get('A')).toEqual({
      property_id: 'A',
      status: 'discarded',
      note: 'Visit on Saturday',
    });
    expect(ledger.size).toBe(0);
  });

  it('changes nothing for a write it never saw start', () => {
    const ledger: WriteLedger = new Map();
    expect(endWrite(ledger, marks, favourite, false)).toBe(marks);
  });
});

describe('a write, with the cache the screen reads', () => {
  const key = userStateKey('user-1');
  const star: UserStatePatch = { property_id: 'B', status: 'favorite' };

  /** A cache, with the marks when `signedIn`, and a write the test answers itself. */
  function setUp(signedIn: boolean) {
    const queryClient = new QueryClient();
    if (signedIn) {
      queryClient.setQueryData(key, marks);
    }
    const answer = { save: () => {}, fail: () => {} };
    const upsertUserState = vi.fn(
      () =>
        new Promise<void>((resolve, reject) => {
          answer.save = resolve;
          answer.fail = () => reject(new Error('No connection'));
        }),
    );
    const api = { upsertUserState } as unknown as Api;
    const write = new MutationObserver(
      queryClient,
      setListingStateMutation(api, 'user-1', queryClient),
    );
    const shown = () => queryClient.getQueryData<UserStateMap>(key);
    return { queryClient, write, answer, upsertUserState, shown };
  }

  it('shows the change before the server answers, and keeps it once saved', async () => {
    const { queryClient, write, answer, upsertUserState, shown } = setUp(true);
    const saved = write.mutate(star);
    await vi.waitFor(() => expect(upsertUserState).toHaveBeenCalledWith(star));
    expect(shown()?.get('B')?.status).toBe('favorite');
    answer.save();
    await saved;
    expect(shown()?.get('B')?.status).toBe('favorite');
    queryClient.clear();
  });

  it('takes back a change that could not be saved', async () => {
    const { queryClient, write, answer, upsertUserState, shown } = setUp(true);
    const saved = write.mutate(star);
    await vi.waitFor(() => expect(upsertUserState).toHaveBeenCalled());
    expect(shown()?.get('B')?.status).toBe('favorite');
    answer.fail();
    await expect(saved).rejects.toThrow('No connection');
    expect(shown()).toEqual(marks);
    queryClient.clear();
  });

  it('makes no marks where there are none: the session ended, and its data with it', async () => {
    // A note is saved as its field goes, which is after the data of the session was cleared.
    const { queryClient, write, answer, upsertUserState, shown } = setUp(false);
    const note: UserStatePatch = { property_id: 'B', note: 'Typed as the session ended' };
    const saved = write.mutate(note);
    await vi.waitFor(() => expect(upsertUserState).toHaveBeenCalledWith(note));
    expect(shown()).toBeUndefined();
    answer.fail();
    await expect(saved).rejects.toThrow('No connection');
    expect(shown()).toBeUndefined();
    queryClient.clear();
  });

  it('settles a write whose marks were cleared while it was on its way', async () => {
    const { queryClient, write, answer, upsertUserState, shown } = setUp(true);
    const saved = write.mutate(star);
    await vi.waitFor(() => expect(upsertUserState).toHaveBeenCalled());
    queryClient.removeQueries({ queryKey: key });
    answer.fail();
    await expect(saved).rejects.toThrow('No connection');
    expect(shown()).toBeUndefined();

    // The next session starts clean: a change that fails goes back to what the marks read then.
    queryClient.setQueryData(key, marks);
    const again = write.mutate({ property_id: 'B', status: 'discarded' });
    await vi.waitFor(() => expect(upsertUserState).toHaveBeenCalledTimes(2));
    answer.fail();
    await expect(again).rejects.toThrow('No connection');
    expect(shown()).toEqual(marks);
    queryClient.clear();
  });

  it('starts clean after a session ended with a write still waiting its turn', async () => {
    const { queryClient, write, answer, upsertUserState, shown } = setUp(true);
    // Two changes of one field: the second waits for the first. The session ends, and what
    // was waiting is dropped with its data: that write is never answered.
    write.mutate(star).catch(() => {});
    write.mutate({ property_id: 'B', status: 'discarded' }).catch(() => {});
    await vi.waitFor(() => expect(upsertUserState).toHaveBeenCalledTimes(1));
    queryClient.clear();
    answer.fail();

    // The next session reads the marks again. A change of the same field that fails goes
    // back to them, with nothing left over from the writes of the session before.
    queryClient.setQueryData(key, marks);
    const again = write.mutate(star);
    await vi.waitFor(() => expect(upsertUserState).toHaveBeenCalledTimes(2));
    expect(shown()?.get('B')?.status).toBe('favorite');
    answer.fail();
    await expect(again).rejects.toThrow('No connection');
    expect(shown()).toEqual(marks);
    queryClient.clear();
  });

  it('leaves the marks of a new session alone when a write of the one before is answered', async () => {
    const { queryClient, write, answer, upsertUserState, shown } = setUp(true);
    const saved = write.mutate(star);
    await vi.waitFor(() => expect(upsertUserState).toHaveBeenCalledTimes(1));
    // Signed out and in again before the answer: the marks are the ones just read.
    queryClient.clear();
    const fresh: UserStateMap = new Map([
      ['B', { property_id: 'B', status: 'discarded', note: null }],
    ]);
    queryClient.setQueryData(key, fresh);
    answer.fail();
    await expect(saved).rejects.toThrow('No connection');
    expect(shown()).toBe(fresh);
    queryClient.clear();
  });
});
