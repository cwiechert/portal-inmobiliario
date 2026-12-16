import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { create } from 'zustand';
import { useApi } from '@/api';
import { fetchAllParts, PAGE_SIZE } from '@/api/paging';
import { ApiError, ID_PARTS } from '@/api/types';
import { HOUR } from './queryClient';
import { ListingRowSchema, type Operation, parseRows } from './schema';

/** The paging key of a raw row: its id, which the server also sorts by. */
function rowKey(row: unknown): string {
  const id = typeof row === 'object' && row !== null ? (row as { id?: unknown }).id : undefined;
  if (typeof id !== 'string') {
    throw new ApiError('unknown', 'A listing row arrived without a text id');
  }
  return id;
}

/** The start of the key of every `useActiveListings` query. */
export const activeListingsKey = ['listings', 'active'] as const;

/** How far a load of the active listings is: the rows that have arrived, of how many. */
export type LoadProgress = { read: number; total: number };

/**
 * The progress of the load of the rents and of that of the sales; null until every part of it
 * (`ID_PARTS`) has said how many it has.
 * Outside the components: a load goes on when the other mode comes on screen.
 */
export const useLoadProgress = create<Record<Operation, LoadProgress | null>>()(() => ({
  rent: null,
  sale: null,
}));

/**
 * Every active rent or every active sale, loaded when its mode is first shown and kept for the
 * session (the data changes once a day).
 */
export function useActiveListings(operation: Operation) {
  const api = useApi();
  return useQuery({
    queryKey: [...activeListingsKey, operation],
    // It does not read the `signal` it is given, so a load the user leaves for the other mode
    // is not cancelled: it ends on its own, and the mode is there on the way back.
    queryFn: async () => {
      useLoadProgress.setState({ [operation]: null });
      const rows = await fetchAllParts(
        ID_PARTS,
        (part, afterId, limit) => api.fetchActiveListingsPage(operation, part, afterId, limit),
        rowKey,
        PAGE_SIZE,
        (read, total) => useLoadProgress.setState({ [operation]: { read, total } }),
      );
      return parseRows(ListingRowSchema, rows);
    },
    staleTime: 4 * HOUR,
    gcTime: 24 * HOUR,
    refetchOnWindowFocus: false,
  });
}

const markedListingsKey = ['listings', 'marked'] as const;

/**
 * Listings by id, whether the portal still lists them or not: the favourites and the listings
 * with a note that are not among the active ones. The id of a listing of the other operation
 * brings no row. While a longer list of ids is on its way, the rows of the list before stay: it
 * is called once per operation, each call with its own, so those are of the same operation.
 */
export function useMarkedListings(ids: readonly string[], operation: Operation) {
  const api = useApi();
  return useQuery({
    queryKey: [...markedListingsKey, operation, ids],
    queryFn: async () => {
      const rows = await api.fetchListingsByIds([...ids], operation);
      return parseRows(ListingRowSchema, rows).rows;
    },
    enabled: ids.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 4 * HOUR,
    gcTime: 24 * HOUR,
    refetchOnWindowFocus: false,
  });
}

/**
 * Asks for listings by id, rents and sales alike, listed or not: what the file of the marks says
 * of each one. Asked when the file is made, since the app may hold one mode alone.
 */
export function useFetchListings() {
  const api = useApi();
  return useMutation({
    // Without a connection it fails, and the user is told. Left to wait for one, as it would be,
    // the file would be saved at some later moment nobody asked for.
    networkMode: 'always',
    mutationFn: async (ids: string[]) =>
      parseRows(ListingRowSchema, await api.fetchListingsByIds(ids, null)).rows,
  });
}
