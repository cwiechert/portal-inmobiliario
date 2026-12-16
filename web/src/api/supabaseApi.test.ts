import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LISTING_COLUMNS, USER_STATE_COLUMNS } from '@/data/schema';
import { supabaseApi } from './supabaseApi';
import { ApiError } from './types';

// The Supabase client is replaced by one that records what the database is asked: no request
// leaves the machine, and no environment value is read.
const db = vi.hoisted(() => ({ from: vi.fn(), getSession: vi.fn() }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: db.from,
    auth: { getSession: db.getSession },
  },
  isAuthApiError: () => false,
  isAuthRetryableFetchError: () => false,
}));

type DataAnswer = {
  /** The rows, or the one row (or null) of a request that ends with `maybeSingle`. */
  data?: unknown;
  count?: number | null;
  error?: { message: string; code?: string } | null;
  status?: number;
};

/**
 * A table of the database that records what it is asked. `select`, `eq`, `is`, `regexMatch`, `gt`,
 * `order` and `retry` go on with the request; `in`, `limit`, `upsert` and `maybeSingle` end it, as they do in the
 * Api, and give the answer.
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
    eq: goesOn('eq'),
    is: goesOn('is'),
    regexMatch: goesOn('regexMatch'),
    gt: goesOn('gt'),
    order: goesOn('order'),
    retry: goesOn('retry'),
    in: ends('in'),
    limit: ends('limit'),
    upsert: ends('upsert'),
    maybeSingle: ends('maybeSingle'),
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
  db.from.mockReset();
  db.getSession.mockReset();
});

/**
 * The mode is part of the request, so a load never brings the listings of the other one. Nothing
 * tells the two types apart: each mode shows apartments and houses.
 */
const RENTS = ['eq', 'operation', 'rent'];
const SALES = ['eq', 'operation', 'sale'];

describe('fetchActiveListingsPage', () => {
  it('reads the first page of the listed rents from all_listings_v, with the count', async () => {
    const row = { id: 'MLC1' };
    const calls = table({ data: [row], count: 1 });

    expect(await supabaseApi.fetchActiveListingsPage('rent', '[024]$', null, 1_000)).toEqual({
      rows: [row],
      count: 1,
    });
    expect(db.from.mock.calls).toEqual([['all_listings_v']]);
    expect(calls).toEqual([
      ['select', LISTING_COLUMNS, { count: 'exact' }],
      RENTS,
      ['is', 'delisted_at', null],
      ['regexMatch', 'id', '[024]$'],
      ['order', 'id'],
      ['limit', 1_000],
    ]);
  });

  it('reads a later page from the last id of the one before, with the same filters', async () => {
    const calls = table();

    expect(await supabaseApi.fetchActiveListingsPage('sale', '[^012468]$', 'MLC5', 1_000)).toEqual({
      rows: [],
      count: null,
    });
    expect(db.from.mock.calls).toEqual([['all_listings_v']]);
    // Without counting again.
    expect(calls).toEqual([
      ['select', LISTING_COLUMNS, undefined],
      SALES,
      ['is', 'delisted_at', null],
      ['regexMatch', 'id', '[^012468]$'],
      ['gt', 'id', 'MLC5'],
      ['order', 'id'],
      ['limit', 1_000],
    ]);
  });

  it('fails with the kind of the error', async () => {
    table({ data: null, error: { message: 'permission denied', code: '42501' }, status: 403 });
    await expect(
      supabaseApi.fetchActiveListingsPage('sale', '[024]$', null, 1_000),
    ).rejects.toMatchObject({
      name: 'ApiError',
      code: 'forbidden',
    });
  });
});

describe('fetchListingsByIds', () => {
  const idsOf = (count: number) => Array.from({ length: count }, (_, index) => `MLC${index}`);

  it('asks all_listings_v for the listings 200 ids at a time, and keeps the order', async () => {
    const calls = table((given) => ({ data: (given[1] as string[]).map((id) => ({ id })) }));
    const ids = idsOf(450);

    const rows = await supabaseApi.fetchListingsByIds(ids, 'sale');
    expect(db.from.mock.calls).toEqual(Array.from({ length: 3 }, () => ['all_listings_v']));
    // Each request by its ids and as a sale, and by nothing else: a listing the portal
    // dropped is what this request is for, and the id of a rent brings no row.
    expect(calls).toEqual(
      [ids.slice(0, 200), ids.slice(200, 400), ids.slice(400)].flatMap((chunk) => [
        ['select', LISTING_COLUMNS],
        SALES,
        ['in', 'id', chunk],
      ]),
    );
    expect(rows.map((row) => (row as { id: string }).id)).toEqual(ids);
  });

  it('asks for the rents and the sales together, and once, when no mode is named', async () => {
    const calls = table();
    await supabaseApi.fetchListingsByIds(['MLC1', 'MLC2'], null);
    // Without the attempts the library makes by itself: the one who asked waits for an answer.
    expect(calls).toEqual([
      ['select', LISTING_COLUMNS],
      ['retry', false],
      ['in', 'id', ['MLC1', 'MLC2']],
    ]);
  });

  it('asks for nothing when there is no id', async () => {
    table();
    expect(await supabaseApi.fetchListingsByIds([], 'rent')).toEqual([]);
    expect(db.from).not.toHaveBeenCalled();
  });

  it('fails with the kind of the error', async () => {
    table({ data: null, error: { message: 'permission denied', code: '42501' }, status: 403 });
    await expect(supabaseApi.fetchListingsByIds(idsOf(2), 'rent')).rejects.toMatchObject({
      name: 'ApiError',
      code: 'forbidden',
    });
  });
});

describe('fetchListingPage', () => {
  const page = {
    property_id: 'MLC1',
    picture_ids: ['776757-MLC81360217425_122024'],
    specs: [['Dormitorios', '3']],
  };

  it('reads three columns of the one row of property_pages, by its key', async () => {
    const calls = table({ data: page });

    expect(await supabaseApi.fetchListingPage('MLC1')).toEqual(page);
    expect(db.from.mock.calls).toEqual([['property_pages']]);
    // The columns are written out: the table also holds how the reading of each page went
    // (when it was asked for, its status, its attempts), and none of that is the app's.
    expect(calls).toEqual([
      ['select', 'property_id,picture_ids,specs'],
      ['eq', 'property_id', 'MLC1'],
      ['maybeSingle'],
    ]);
  });

  it('gives null for a listing that has no row', async () => {
    table({ data: null });
    expect(await supabaseApi.fetchListingPage('MLC2')).toBeNull();
  });

  it('fails with the kind of the error', async () => {
    table({ data: null, error: { message: 'permission denied', code: '42501' }, status: 403 });
    await expect(supabaseApi.fetchListingPage('MLC1')).rejects.toMatchObject({
      name: 'ApiError',
      code: 'forbidden',
    });

    table({ data: null, error: { message: 'Failed to fetch' }, status: 0 });
    await expect(supabaseApi.fetchListingPage('MLC1')).rejects.toMatchObject({
      name: 'ApiError',
      code: 'network',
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

describe('pictureUrl', () => {
  const ID = '776757-MLC81360217425_122024';

  it('gives the address of the small picture and of the large one on the picture server', () => {
    expect(supabaseApi.pictureUrl(ID, 'small')).toBe(
      'https://http2.mlstatic.com/D_NQ_NP_776757-MLC81360217425_122024-V.webp',
    );
    expect(supabaseApi.pictureUrl(ID, 'large')).toBe(
      'https://http2.mlstatic.com/D_NQ_NP_2X_776757-MLC81360217425_122024-O.webp',
    );
    // An address is text: nothing is asked of the backend for it.
    expect(db.from).not.toHaveBeenCalled();
  });

  it('takes every id the pipeline takes: 5 to 7 digits, then any site of the portal', () => {
    expect(supabaseApi.pictureUrl('12345-MLA7000000001_052025', 'small')).toBe(
      'https://http2.mlstatic.com/D_NQ_NP_12345-MLA7000000001_052025-V.webp',
    );
    expect(supabaseApi.pictureUrl('1234567-MLC1_012026', 'large')).toBe(
      'https://http2.mlstatic.com/D_NQ_NP_2X_1234567-MLC1_012026-O.webp',
    );
  });

  it('gives no address for text that is not the id of a picture', () => {
    const notIds = [
      '',
      // The path of a cover in the storage the app read before.
      'MLC1525161537/00.webp',
      // An id with something before it or after it.
      `${ID}-V.webp`,
      `${ID}/../../other`,
      `https://example.test/${ID}`,
      ` ${ID}`,
      `${ID}\n`,
      // Not quite an id.
      '776757-mlc81360217425_122024',
      '776757-MXC81360217425_122024',
      '7767-MLC81360217425_122024',
      '77675700-MLC81360217425_122024',
      '776757-MLC_122024',
      '776757-MLC81360217425_1220',
      '776757-MLC81360217425_1220245',
    ];
    for (const text of notIds) {
      expect(supabaseApi.pictureUrl(text, 'small')).toBeNull();
      expect(supabaseApi.pictureUrl(text, 'large')).toBeNull();
    }
  });
});
