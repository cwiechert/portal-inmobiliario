import { QueryClientProvider } from '@tanstack/react-query';
import { NuqsAdapter } from 'nuqs/adapters/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/App';
import { ApiContext, loadApi } from '@/api';
import { StartupError } from '@/app/StartupError';
import { AuthProvider } from '@/auth/AuthProvider';
import { queryClient } from '@/data/queryClient';
import { removeSavedCoverUrls } from '@/lib/storage';
import './index.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element #root is missing from index.html');
}
const root = createRoot(container);

// What the app saved in the browser while it showed the stored covers. For one release only:
// this call goes in the release after milestone 13.1, with the function.
removeSavedCoverUrls();

// Test helpers for the dev server and mock mode; a production build drops this branch.
if (import.meta.env.DEV || import.meta.env.MODE === 'mock') {
  void import('@/app/testHook').then(({ installTestHook }) => installTestHook(queryClient));
}

loadApi().then(
  (api) => {
    root.render(
      <StrictMode>
        <NuqsAdapter>
          <ApiContext value={api}>
            <QueryClientProvider client={queryClient}>
              <AuthProvider>
                <App />
              </AuthProvider>
            </QueryClientProvider>
          </ApiContext>
        </NuqsAdapter>
      </StrictMode>,
    );
  },
  (error: unknown) => {
    root.render(
      <StrictMode>
        <StartupError error={error} />
      </StrictMode>,
    );
  },
);
