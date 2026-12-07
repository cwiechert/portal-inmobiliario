import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LISTING_COLUMNS, USER_STATE_COLUMNS } from '@/data/schema';
import { supabaseApi } from './supabaseApi';
import { ApiError } from './types';

// The Supabase client is replaced by one that records what the storage server and the database
// are asked: no request leaves the machine, and no environment value is read.
const storage = vi.hoisted(() => ({ from: vi.fn(), createSignedUrls: vi.fn() }));
const db = vi.hoisted(() => ({ from: vi.fn(), getSession: vi.fn() }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    storage: { from: storage.from },
    from: db.from,
    auth: { getSession: db.getSession },
  },
  isAuthApiError: () => false,
  isAuthRetryableFetchError: () => false,
}));

type Answer = {
  data: { path: string; signedUrl: string; error: string | null }[] | null;
  error: { message: string; status?: number } | null;
};

/** What the server answers for a chunk: every path signed, but those named in `failed`. */
function signedAnswer(paths: string[], failed: string[] = []): Answer {
  return {
    data: paths.map((path) =>
      failed.includes(path)
        ? { path, signedUrl: '', error: 'Object not found' }
        : { path, signedUrl: `https://example.test/${path}?token=t`, error: null },
    ),
    error: null,
  };
}

/** The requests made so far, each with the function that answers it. */
function pendingRequests() {
  const requests: { paths: string[]; answer: (answer: Answer) => void }[] = [];
  storage.createSignedUrls.mockImplementation(
    (paths: string[]) =>
      new Promise<Answer>((resolve) => {
        requests.push({ paths, answer: resolve });
      }),
  );
  return requests;
}

const pathsOf = (count: number) =>
  Array.from({ length: count }, (_, index) => `MLC${index}/00.webp`);

type DataAnswer = {
  data?: unknown[] | null;
  count?: number | null;
  error?: { message: string; code?: string } | null;
  status?: number;
};

/**
 * A table of the database that records what it is asked. `select`, `gt` and `order` go on with
 * the request; `in`, `limit` and `upsert` end it, as they do in the Api, and give the answer.
 */
function table(answer: DataAnswer | ((call: unknown[]) => DataAnswer) = {}) {
  const calls: unknown[][] = [];
  const answerTo = (call: unknown[]) => ({
    data: [],
    count: null,
    error: null,
    status: 200,
    ...(typeof answer === 'function' ? answer(call) : answer),
  });
  const goesOn = (method: string) =>
    vi.fn((...given: unknown[]) => {
      calls.push([method, ...given]);
      return query;
    });
  const ends = (method: string) =>
    vi.fn(async (...given: unknown[]) => {
      calls.push([method, ...given]);
      return answerTo(given);
    });
  const query = {
    select: goesOn('select'),
    gt: goesOn('gt'),
    order: goesOn('order'),
    in: ends('in'),
    limit: ends('limit'),
    upsert: ends('upsert'),
  };
  db.from.mockReturnValue(query);
  return calls;
}

const signedInAs = (userId: string | null) =>
  db.getSession.mockResolvedValue({
    data: { session: userId === null ? null : { user: { id: userId } } },
    error: null,
  });

beforeEach(() => {
  storage.createSignedUrls.mockReset();
  storage.from.mockReset();
  storage.from.mockReturnValue({ createSignedUrls: storage.createSignedUrls });
  db.from.mockReset();
  db.getSession.mockReset();
});

describe('signCoverUrls', () => {
  it('asks for every chunk of 500 paths at the same time', async () => {
    const requests = pendingRequests();
    const paths = pathsOf(1_200);

    const signing = supabaseApi.signCoverUrls(paths, 3_600);
    // Nothing has been answered yet, and all three requests are already out.
    expect(requests.map((request) => request.paths.length)).toEqual([500, 500, 200]);
    expect(storage.from).toHaveBeenCalledWith('property-pictures');
    expect(storage.createSignedUrls).toHaveBeenCalledWith(paths.slice(0, 500), 3_600);

    for (const request of requests) {
      request.answer(signedAnswer(request.paths));
    }
    expect(await signing).toHaveLength(1_200);
  });

  it('keeps the order of the paths, whichever chunk is answered first', async () => {
    const requests = pendingRequests();
    const paths = pathsOf(1_200);

    const signing = supabaseApi.signCoverUrls(paths, 3_600);
    for (const request of [...requests].reverse()) {
      request.answer(signedAnswer(request.paths));
      await Promise.resolve();
    }
    const signed = await signing;
    expect(signed.map((item) => item.path)).toEqual(paths);
    expect(signed[0]).toEqual({ path: paths[0], url: `https://example.test/${paths[0]}?token=t` });
    expect(signed[1_199]?.url).toBe(`https://example.test/${paths[1_199]}?token=t`);
  });

  it('gives no URL for a path the server could not sign', async () => {
    storage.createSignedUrls.mockImplementation(async (paths: string[]) =>
      signedAnswer(paths, ['MLC1/00.webp']),
    );
    expect(await supabaseApi.signCoverUrls(pathsOf(3), 60)).toEqual([
      { path: 'MLC0/00.webp', url: 'https://example.test/MLC0/00.webp?token=t' },
      { path: 'MLC1/00.webp', url: null },
      { path: 'MLC2/00.webp', url: 'https://example.test/MLC2/00.webp?token=t' },
    ]);
  });

  it('fails as a whole when one chunk fails, with the kind of the error', async () => {
    const answers: Answer[] = [
      signedAnswer(pathsOf(500)),
      { data: null, error: { message: 'new row violates row-level security', status: 403 } },
    ];
    storage.createSignedUrls.mockImplementation(async () => answers.shift());
    const refused = await supabaseApi.signCoverUrls(pathsOf(700), 60).catch((error) => error);
    expect(refused).toBeInstanceOf(ApiError);
    expect(refused.code).toBe('forbidden');

    // No status: the request never got an answer.
    storage.createSignedUrls.mockImplementation(async () => ({
      data: null,
      error: { message: 'Failed to fetch' },
    }));
    await expect(supabaseApi.signCoverUrls(pathsOf(700), 60)).rejects.toMatchObject({
      name: 'ApiError',
      code: 'network',
    });
  });

  it('asks for nothing when there is no path', async () => {
    expect(await supabaseApi.signCoverUrls([], 60)).toEqual([]);
    expect(storage.createSignedUrls).not.toHaveBeenCalled();
  });
});

describe('fetchListingsByIds', () => {
  const idsOf = (count: number) => Array.from({ length: count }, (_, index) => `MLC${index}`);

  it('asks for the listings 200 ids at a time, delisted or not, and keeps the order', async () => {
    const calls = table((given) => ({ data: (given[1] as string[]).map((id) => ({ id })) }));
    const ids = idsOf(450);

    const rows = await supabaseApi.fetchListingsByIds(ids);
    expect(db.from).toHaveBeenCalledTimes(3);
    expect(db.from).toHaveBeenCalledWith('listings_v');
    expect(calls.filter(([method]) => method === 'select')).toEqual(
      Array.from({ length: 3 }, () => ['select', LISTING_COLUMNS]),
    );
    // By id alone: a listing the portal dropped is what this request is for.
    expect(calls.filter(([method]) => method === 'in')).toEqual([
      ['in', 'id', ids.slice(0, 200)],
      ['in', 'id', ids.slice(200, 400)],
      ['in', 'id', ids.slice(400)],
    ]);
    expect(rows.map((row) => (row as { id: string }).id)).toEqual(ids);
  });

  it('asks for nothing when there is no id', async () => {
    table();
    expect(await supabaseApi.fetchListingsByIds([])).toEqual([]);
    expect(db.from).not.toHaveBeenCalled();
  });

  it('fails with the kind of the error', async () => {
    table({ data: null, error: { message: 'permission denied', code: '42501' }, status: 403 });
    await expect(supabaseApi.fetchListingsByIds(idsOf(2))).rejects.toMatchObject({
      name: 'ApiError',
      code: 'forbidden',
    });
  });
});

describe('fetchUserStatePage', () => {
  it('reads the first page in the order of the listing ids, with the count', async () => {
    const mark = { property_id: 'MLC1', status: 'favorite', note: null };
    const calls = table({ data: [mark], count: 1 });

    expect(await supabaseApi.fetchUserStatePage(null, 1_000)).toEqual({ rows: [mark], count: 1 });
    expect(db.from).toHaveBeenCalledWith('user_listing_state');
    // No filter by user: the policies of the table show a user their own rows only.
    expect(calls).toEqual([
      ['select', USER_STATE_COLUMNS, { count: 'exact' }],
      ['order', 'property_id'],
      ['limit', 1_000],
    ]);
  });

  it('reads a later page from the last id of the one before, without counting again', async () => {
    const calls = table();

    expect(await supabaseApi.fetchUserStatePage('MLC5', 1_000)).toEqual({ rows: [], count: null });
    expect(calls).toEqual([
      ['select', USER_STATE_COLUMNS, undefined],
      ['gt', 'property_id', 'MLC5'],
      ['order', 'property_id'],
      ['limit', 1_000],
    ]);
  });

  it('fails with the kind of the error', async () => {
    table({ data: null, error: { message: 'Failed to fetch' }, status: 0 });
    await expect(supabaseApi.fetchUserStatePage(null, 1_000)).rejects.toMatchObject({
      name: 'ApiError',
      code: 'network',
    });
  });
});

describe('upsertUserState', () => {
  const CONFLICT = { onConflict: 'user_id,property_id' };

  it('sends the status alone, so the note of the row keeps its value', async () => {
    const calls = table();
    signedInAs('user-1');

    await supabaseApi.upsertUserState({ property_id: 'MLC1', status: 'favorite' });
    expect(db.from).toHaveBeenCalledWith('user_listing_state');
    // `toEqual` on the whole object: a `note` key, even an empty one, would fail it.
    expect(calls).toEqual([
      ['upsert', { user_id: 'user-1', property_id: 'MLC1', status: 'favorite' }, CONFLICT],
    ]);
    expect(Object.keys(calls[0]?.[1] as object)).toEqual(['user_id', 'property_id', 'status']);
  });

  it('sends the note alone, so the status of the row keeps its value', async () => {
    const calls = table();
    signedInAs('user-1');

    await supabaseApi.upsertUserState({ property_id: 'MLC1', note: 'Bright' });
    await supabaseApi.upsertUserState({ property_id: 'MLC1', note: null });
    expect(calls).toEqual([
      ['upsert', { user_id: 'user-1', property_id: 'MLC1', note: 'Bright' }, CONFLICT],
      ['upsert', { user_id: 'user-1', property_id: 'MLC1', note: null }, CONFLICT],
    ]);
    expect(Object.keys(calls[0]?.[1] as object)).toEqual(['user_id', 'property_id', 'note']);
  });

  it('writes nothing without a session', async () => {
    const calls = table();
    signedInAs(null);

    const refused = await supabaseApi
      .upsertUserState({ property_id: 'MLC1', status: 'discarded' })
      .catch((error) => error);
    expect(refused).toBeInstanceOf(ApiError);
    expect(refused.code).toBe('forbidden');
    expect(calls).toEqual([]);
  });

  it('fails with the kind of the error when the server refuses or does not answer', async () => {
    signedInAs('user-1');
    table({
      error: { message: 'new row violates row-level security', code: '42501' },
      status: 403,
    });
    await expect(
      supabaseApi.upsertUserState({ property_id: 'MLC1', status: null }),
    ).rejects.toMatchObject({ name: 'ApiError', code: 'forbidden' });

    table({ error: { message: 'Failed to fetch' }, status: 0 });
    await expect(
      supabaseApi.upsertUserState({ property_id: 'MLC1', status: null }),
    ).rejects.toMatchObject({ name: 'ApiError', code: 'network' });
  });
});
