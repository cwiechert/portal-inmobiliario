import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/App';
import { ApiContext, loadApi } from '@/api';
import { StartupError } from '@/app/StartupError';
import { AuthProvider } from '@/auth/AuthProvider';
import { queryClient } from '@/data/queryClient';
import './index.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element #root is missing from index.html');
}
const root = createRoot(container);

loadApi().then(
  (api) => {
    root.render(
      <StrictMode>
        <ApiContext value={api}>
          <QueryClientProvider client={queryClient}>
            <AuthProvider>
              <App />
            </AuthProvider>
          </QueryClientProvider>
        </ApiContext>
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
