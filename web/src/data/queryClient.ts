import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/types';

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Retry a failed read once, but not a missing permission: that needs a fix, not a retry.
      retry: (failureCount, error) =>
        failureCount < 1 && !(error instanceof ApiError && error.code === 'forbidden'),
    },
  },
});
