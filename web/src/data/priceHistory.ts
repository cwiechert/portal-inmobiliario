import { useQuery } from '@tanstack/react-query';
import { useApi } from '@/api';
import { HOUR } from './queryClient';
import { type ListingRow, PriceVersionSchema, parseRows } from './schema';

/**
 * The versions of a listing with the price of each, asked for only when its price has changed
 * (and never for a project, which shows none).
 * They stay as they are until it changes again, which comes with another `price_changed_at`; the
 * rates they are converted at are of the day, so they are read again after an hour.
 */
export function usePriceHistory(
  listing: Pick<ListingRow, 'id' | 'is_project' | 'price_change_count' | 'price_changed_at'>,
) {
  const api = useApi();
  return useQuery({
    queryKey: ['price-history', listing.id, listing.price_changed_at],
    queryFn: async () =>
      parseRows(PriceVersionSchema, await api.fetchPriceHistory(listing.id)).rows,
    enabled: listing.price_change_count > 0 && !listing.is_project,
    staleTime: HOUR,
  });
}
