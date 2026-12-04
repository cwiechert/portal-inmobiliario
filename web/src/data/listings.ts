import { useQuery } from '@tanstack/react-query';
import { useApi } from '@/api';
import { fetchAllPages } from '@/api/paging';
import { ApiError } from '@/api/types';
import { HOUR, MINUTE } from './queryClient';
import { ListingRowSchema, parseRows } from './schema';

/** The paging key of a raw row: its id, which the server also sorts by. */
function rowKey(row: unknown): string {
  const id = typeof row === 'object' && row !== null ? (row as { id?: unknown }).id : undefined;
  if (typeof id !== 'string') {
    throw new ApiError('unknown', 'A listing row arrived without a text id');
  }
  return id;
}

export const activeListingsKey = ['listings', 'active'] as const;

/** Every active listing, loaded once and kept for the session (the data changes once a day). */
export function useActiveListings() {
  const api = useApi();
  return useQuery({
    queryKey: activeListingsKey,
    queryFn: async () => {
      const rows = await fetchAllPages(
        (afterId, limit) => api.fetchActiveListingsPage(afterId, limit),
        rowKey,
      );
      return parseRows(ListingRowSchema, rows);
    },
    staleTime: 30 * MINUTE,
    gcTime: 24 * HOUR,
    refetchOnWindowFocus: false,
  });
}
