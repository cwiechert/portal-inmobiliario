import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import type { SignedUrl } from '@/api/types';
import { memoryStore } from '@/lib/storage';
import {
  COVER_URL_SECONDS,
  type CoverUrls,
  clearCoverUrls,
  coverUrlsKey,
  coverUrlsQuery,
  readCoverUrls,
  toCoverUrls,
  usableCoverUrls,
} from './coverUrls';

const HOUR = 3_600_000;
const NOW = 1_800_000_000_000;

describe('readCoverUrls', () => {
  it('returns what was saved', () => {
    const store = memoryStore();
    const saved = { 'a.webp': { url: 'https://example.test/a', expiresAt: NOW } };
    store.set('key', JSON.stringify(saved));
    expect(readCoverUrls(store, 'key')).toEqual(saved);
  });

  it('returns nothing for a missing, broken or unexpected value', () => {
    const store = memoryStore();
    expect(readCoverUrls(store, 'key')).toEqual({});
    store.set('key', '{not json');
    expect(readCoverUrls(store, 'key')).toEqual({});
    store.set('key', JSON.stringify({ 'a.webp': { url: 5 } }));
    expect(readCoverUrls(store, 'key')).toEqual({});
  });
});

describe('usableCoverUrls', () => {
  const saved = {
    fresh: { url: 'https://example.test/fresh', expiresAt: NOW + 13 * HOUR },
    ending: { url: 'https://example.test/ending', expiresAt: NOW + 11 * HOUR },
    expired: { url: 'https://example.test/expired', expiresAt: NOW - HOUR },
    unwanted: { url: 'https://example.test/unwanted', expiresAt: NOW + 100 * HOUR },
  };

  it('keeps wanted URLs with more than 12 hours left', () => {
    const usable = usableCoverUrls(saved, ['fresh', 'ending', 'expired', 'new'], NOW);
    expect(Object.keys(usable)).toEqual(['fresh']);
  });
});

describe('toCoverUrls', () => {
  it('dates each URL 7 days ahead and leaves out a path that was not signed', () => {
    const urls = toCoverUrls(
      [
        { path: 'a.webp', url: 'https://example.test/a' },
        { path: 'b.webp', url: null },
      ],
      NOW,
    );
    expect(urls).toEqual({
      'a.webp': { url: 'https://example.test/a', expiresAt: NOW + COVER_URL_SECONDS * 1000 },
    });
  });
});

describe('clearCoverUrls', () => {
  it('removes the saved URLs of every account and nothing else', () => {
    const store = memoryStore();
    store.set('pi:cover-urls:v1:production:user-1', '{}');
    store.set('pi:cover-urls:v1:mock:user-2', '{}');
    store.set('other', 'kept');
    clearCoverUrls(store);
    expect(store.keys()).toEqual(['other']);
  });
});

describe('coverUrlsQuery', () => {
  const USER = 'user-1';
  const rows = [{ cover_path: 'a.webp' }, { cover_path: 'b.webp' }, { cover_path: null }];
  const signAll = (paths: string[]): SignedUrl[] =>
    paths.map((path) => ({ path, url: `https://example.test/new/${path}` }));

  /** A query client and a browser store that already holds `saved`. */
  function setup(saved: CoverUrls, sign: (paths: string[]) => Promise<SignedUrl[]>) {
    const store = memoryStore();
    store.set(coverUrlsKey(USER), JSON.stringify(saved));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const signCoverUrls = vi.fn(sign);
    const query = coverUrlsQuery({
      api: { signCoverUrls },
      queryClient,
      store,
      userId: USER,
      loadedAt: 1,
      rows,
    });
    return { store, queryClient, signCoverUrls, query };
  }
  // The query reads the real clock.
  const savedA = () => ({
    'a.webp': { url: 'https://example.test/a', expiresAt: Date.now() + 100 * HOUR },
  });

  it('signs only the covers without a saved URL and saves them all', async () => {
    const saved = savedA();
    const { store, queryClient, signCoverUrls, query } = setup(saved, async (paths) =>
      signAll(paths),
    );

    const urls = await queryClient.fetchQuery(query);

    expect(signCoverUrls).toHaveBeenCalledExactlyOnceWith(['b.webp'], COVER_URL_SECONDS);
    expect(urls['a.webp']).toEqual(saved['a.webp']);
    expect(urls['b.webp']?.url).toBe('https://example.test/new/b.webp');
    expect(readCoverUrls(store, coverUrlsKey(USER))).toEqual(urls);
  });

  it('asks the server for nothing when every cover has a saved URL', async () => {
    const saved = {
      ...savedA(),
      'b.webp': { url: 'https://example.test/b', expiresAt: Date.now() + 100 * HOUR },
    };
    const { queryClient, signCoverUrls, query } = setup(saved, async (paths) => signAll(paths));

    expect(await queryClient.fetchQuery(query)).toEqual(saved);
    expect(signCoverUrls).not.toHaveBeenCalled();
  });

  it('keeps the saved covers when signing the new ones fails', async () => {
    const saved = savedA();
    const { store, queryClient, query } = setup(saved, () => Promise.reject(new Error('offline')));

    await expect(queryClient.fetchQuery(query)).rejects.toThrow('offline');

    expect(queryClient.getQueryState(query.queryKey)?.status).toBe('error');
    expect(queryClient.getQueryData(query.queryKey)).toEqual(saved);
    expect(readCoverUrls(store, coverUrlsKey(USER))).toEqual(saved);
  });

  it('saves nothing when the session ends while the server is signing', async () => {
    let answer: (signed: SignedUrl[]) => void = () => {};
    const { store, queryClient, signCoverUrls, query } = setup(
      savedA(),
      () =>
        new Promise<SignedUrl[]>((resolve) => {
          answer = resolve;
        }),
    );

    const load = queryClient.fetchQuery(query).catch(() => 'cancelled');
    await vi.waitFor(() => expect(signCoverUrls).toHaveBeenCalled());
    // What AuthProvider does on sign-out.
    queryClient.clear();
    clearCoverUrls(store);
    answer(signAll(['b.webp']));
    await load;
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(store.keys()).toEqual([]);
  });
});
