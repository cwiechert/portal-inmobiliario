import { useQuery } from '@tanstack/react-query';
import { useApi } from '@/api';
import { MINUTE } from './queryClient';
import { RatesSchema } from './schema';

/** Today's UF and dollar values, and the database's "now" and "today" in Chile time. */
export function useRates() {
  const api = useApi();
  return useQuery({
    queryKey: ['rates'],
    queryFn: async () => RatesSchema.parse(await api.fetchRates()),
    staleTime: 30 * MINUTE,
    refetchOnWindowFocus: true,
  });
}
