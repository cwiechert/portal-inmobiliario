import { useQuery } from '@tanstack/react-query';
import { useApi } from '@/api';
import { useSession } from '@/auth/AuthProvider';

/** A signed URL gives 7 days of access to one picture of the private bucket. */
export const COVER_URL_SECONDS = 7 * 24 * 60 * 60;

/**
 * The signed URL of one cover picture, or null when there is none. Milestone 8 replaces this with
 * a cache that signs every cover in batches and keeps the URLs across reloads.
 */
export function useCoverUrl(path: string | null) {
  const api = useApi();
  const { userId } = useSession();
  return useQuery({
    queryKey: ['cover-urls', userId, path],
    queryFn: async () => {
      if (path === null) {
        return null;
      }
      const [signed] = await api.signCoverUrls([path], COVER_URL_SECONDS);
      return signed?.url ?? null;
    },
    enabled: path !== null,
    staleTime: Number.POSITIVE_INFINITY,
  });
}
