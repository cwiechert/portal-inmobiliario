import { useQuery } from '@tanstack/react-query';
import { useApi } from '@/api';
import { MINUTE } from './queryClient';
import { SearchAreaSchema } from './schema';

/** The rectangle the pipeline searched in its last run; null when no run has recorded one. */
export function useSearchArea() {
  const api = useApi();
  return useQuery({
    queryKey: ['search-area'],
    queryFn: async () => {
      const row = await api.fetchSearchArea();
      return row === null ? null : SearchAreaSchema.parse(row);
    },
    staleTime: 30 * MINUTE,
    refetchOnWindowFocus: false,
  });
}
