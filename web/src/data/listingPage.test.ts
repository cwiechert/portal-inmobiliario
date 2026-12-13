import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import type { Api } from '@/api/types';
import { listing } from '@/domain/testListing';
import { listingPageQuery } from './listingPage';
import type { ListingRow } from './schema';

const READ_AT = '2026-11-30T08:25:41';
const read = listing('MLC1', -33.41, -70.58, { page_read_at: READ_AT });
const alsoRead = listing('MLC2', -33.42, -70.59, { page_read_at: READ_AT });
const neverRead = listing('MLC3', -33.43, -70.6, { page_read_at: null });

const pageOf = (id: string) => ({
  property_id: id,
  picture_ids: [`776757-${id}81360217425_122024`],
  specs: [['Dormitorios', '3']],
});

/** A backend that records which pages it is asked for. */
function setUp(answer: (id: string) => unknown = pageOf) {
  // One try: the app's own client tries a failed reading once more, which is not what is
  // looked at here.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const fetchListingPage = vi.fn(async (id: string) => answer(id));
  const api = { fetchListingPage } as unknown as Api;
  /** What a listing that opens does: it reads its page for as long as it is on screen. */
  const open = (row: ListingRow) => {
    const reader = new QueryObserver(queryClient, listingPageQuery(api, row));
    const close = reader.subscribe(() => {});
    return { result: () => reader.getCurrentResult(), close };
  };
  return { queryClient, fetchListingPage, open };
}

/** Time for a request that should not be made to be made all the same. */
const aMoment = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('listingPageQuery', () => {
  it('asks for the page of a listing whose page was read, and gives it', async () => {
    const { queryClient, fetchListingPage, open } = setUp();
    const { result } = open(read);

    await vi.waitFor(() => expect(result().data).toEqual(pageOf('MLC1')));
    expect(fetchListingPage.mock.calls).toEqual([['MLC1']]);
    queryClient.clear();
  });

  it('asks nothing for a listing whose page was never read', async () => {
    const { queryClient, fetchListingPage, open } = setUp();
    const { result } = open(neverRead);

    await aMoment();
    expect(fetchListingPage).not.toHaveBeenCalled();
    expect(result()).toMatchObject({ data: undefined, fetchStatus: 'idle', isPending: true });
    queryClient.clear();
  });

  it('asks again for a page that was read again', async () => {
    const { queryClient, fetchListingPage, open } = setUp();
    const first = open(read);
    await vi.waitFor(() => expect(first.result().isSuccess).toBe(true));
    first.close();

    fetchListingPage.mockResolvedValue({ ...pageOf('MLC1'), picture_ids: [] });
    const { result } = open({ ...read, page_read_at: '2026-12-13T21:04:10' });
    await vi.waitFor(() => expect(result().data?.picture_ids).toEqual([]));
    expect(fetchListingPage).toHaveBeenCalledTimes(2);
    queryClient.clear();
  });

  it('asks once per listing: opened again, it has its page already', async () => {
    const { queryClient, fetchListingPage, open } = setUp();
    const first = open(read);
    await vi.waitFor(() => expect(first.result().isSuccess).toBe(true));
    first.close();

    const again = open(read);
    expect(again.result().data).toEqual(pageOf('MLC1'));
    await aMoment();
    expect(again.result().fetchStatus).toBe('idle');
    // Nor is it among what a return to the tab or to the network reads again: it never
    // counts as out of date.
    await queryClient.refetchQueries({ stale: true });
    expect(fetchListingPage).toHaveBeenCalledTimes(1);
    queryClient.clear();
  });

  it('keeps the page of each listing apart', async () => {
    const { queryClient, fetchListingPage, open } = setUp();
    const one = open(read);
    const other = open(alsoRead);

    await vi.waitFor(() => expect(other.result().isSuccess).toBe(true));
    await vi.waitFor(() => expect(one.result().isSuccess).toBe(true));
    expect(one.result().data).toEqual(pageOf('MLC1'));
    expect(other.result().data).toEqual(pageOf('MLC2'));
    expect(fetchListingPage.mock.calls).toEqual([['MLC1'], ['MLC2']]);
    queryClient.clear();
  });

  it('gives null for a listing that has no row', async () => {
    const { queryClient, open } = setUp(() => null);
    const { result } = open(read);

    await vi.waitFor(() => expect(result().isSuccess).toBe(true));
    expect(result().data).toBeNull();
    queryClient.clear();
  });

  it('fails for a row that is not what the app reads, instead of showing a part of it', async () => {
    const { queryClient, open } = setUp((id) => ({ ...pageOf(id), specs: { Dormitorios: '3' } }));
    const { result } = open(read);

    await vi.waitFor(() => expect(result().isError).toBe(true));
    expect(result().data).toBeUndefined();
    queryClient.clear();
  });
});
