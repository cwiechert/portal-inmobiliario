import { useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, use, useEffect, useRef, useState } from 'react';
import { useApi } from '@/api';
import type { Session } from '@/api/types';
import { clearCoverUrls } from '@/data/coverUrls';

export type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; session: Session };

const AuthContext = createContext<AuthState | null>(null);

function toState(session: Session | null): AuthState {
  return session ? { status: 'signedIn', session } : { status: 'signedOut' };
}

/** Keeps the previous object when nothing visible changed, so a token refresh re-renders nothing. */
function sameState(a: AuthState, b: AuthState): boolean {
  if (a.status === 'signedIn' && b.status === 'signedIn') {
    return a.session.userId === b.session.userId && a.session.email === b.session.email;
  }
  return a.status === b.status;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const api = useApi();
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    const apply = (session: Session | null) => {
      if (!active) {
        return;
      }
      const next = toState(session);
      setState((previous) => (sameState(previous, next) ? previous : next));
    };
    const unsubscribe = api.onAuthChange(apply);
    // A session that cannot be read (for example a failed token refresh) ends signed out.
    api.getSession().then(apply, () => apply(null));
    return () => {
      active = false;
      unsubscribe();
    };
  }, [api]);

  // Drop every cached query when the session ends or changes hands, whatever ended it: the
  // sign-out button, a refresh the server rejected, or a sign-out in another tab. Signed URLs,
  // also the ones saved in the browser, give 7 days of access to private pictures.
  const queryClient = useQueryClient();
  const previous = useRef(state);
  useEffect(() => {
    const before = previous.current;
    previous.current = state;
    const ended = before.status === 'signedIn' && state.status !== 'signedIn';
    const switched =
      before.status === 'signedIn' &&
      state.status === 'signedIn' &&
      before.session.userId !== state.session.userId;
    if (ended || switched) {
      queryClient.clear();
    }
    // Also when the app opens already signed out (the session ran out while it was closed).
    if (state.status === 'signedOut' || switched) {
      clearCoverUrls();
    }
  }, [state, queryClient]);

  return <AuthContext value={state}>{children}</AuthContext>;
}

export function useAuth(): AuthState {
  const state = use(AuthContext);
  if (!state) {
    throw new Error('useAuth() needs an <AuthProvider> above it');
  }
  return state;
}

/** The current session, for components that only render while signed in. */
export function useSession(): Session {
  const state = useAuth();
  if (state.status !== 'signedIn') {
    throw new Error('useSession() was called while signed out');
  }
  return state.session;
}
