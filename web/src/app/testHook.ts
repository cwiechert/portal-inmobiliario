// `window.__test`: helpers for Playwright and for driving the app by hand. Loaded only in the dev
// server and in mock mode (see main.tsx), never in a production build. The map helpers of design
// 4.6 are added with the map (milestones 7 and 8).
import type { QueryClient } from '@tanstack/react-query';
import { activeListingsKey } from '@/data/listings';

export type TestHook = {
  /**
   * Resolves once the listings have loaded and no query or mutation is pending. Call it after
   * signing in: on the login page it waits until a sign-in loads the listings.
   */
  whenIdle(): Promise<void>;
};

declare global {
  interface Window {
    __test?: TestHook;
  }
}

export function installTestHook(queryClient: QueryClient) {
  window.__test = {
    whenIdle: () =>
      new Promise((resolve) => {
        const isIdle = () =>
          queryClient.getQueryState(activeListingsKey)?.status === 'success' &&
          queryClient.isFetching() === 0 &&
          queryClient.isMutating() === 0;
        const check = () => {
          // Wait a frame so queries that a render is about to start are counted.
          requestAnimationFrame(() => {
            if (isIdle()) {
              unsubscribe();
              resolve();
            }
          });
        };
        const unsubscribe = queryClient.getQueryCache().subscribe(check);
        check();
      }),
  };
}
