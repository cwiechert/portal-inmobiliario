import { queryOptions, useQuery } from '@tanstack/react-query';
import { useApi } from '@/api';
import type { Api } from '@/api/types';
import { HOUR } from './queryClient';
import { type ListingPage, ListingPageSchema, type ListingRow } from './schema';

/**
 * What the pipeline read on a listing's own page: its pictures and its specifications. Asked
 * for only when that page was read (`page_read_at`), and once per reading: what it gave stays
 * as it is until the pipeline reads the page again, which comes with another `page_read_at`.
 * Null when the table has no row for the listing.
 */
export function listingPageQuery(api: Api, listing: Pick<ListingRow, 'id' | 'page_read_at'>) {
  return queryOptions({
    queryKey: ['listing-page', listing.id, listing.page_read_at],
    queryFn: async (): Promise<ListingPage | null> => {
      const row = await api.fetchListingPage(listing.id);
      return row === null ? null : ListingPageSchema.parse(row);
    },
    enabled: listing.page_read_at !== null,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 24 * HOUR,
  });
}

export function useListingPage(listing: Pick<ListingRow, 'id' | 'page_read_at'>) {
  return useQuery(listingPageQuery(useApi(), listing));
}
