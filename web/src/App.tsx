import { AppShell } from '@/app/AppShell';
import { useAuth } from '@/auth/AuthProvider';
import { LoginPage } from '@/auth/LoginPage';

/** No router: the URL only carries view state, so the login page leaves it untouched. */
export function App() {
  const auth = useAuth();
  if (auth.status === 'loading') {
    return <div className="min-h-svh" aria-busy="true" />;
  }
  return auth.status === 'signedIn' ? <AppShell /> : <LoginPage />;
}
