// The Api in mock mode (`npm run dev:mock`, end-to-end tests): synthetic data held in memory, one
// fixed account, no network. Loaded only through the dynamic import in api/index.ts, so a normal
// build contains none of it.
import { generateListings, MOCK_RATES, MOCK_SEARCH_AREA } from '../mocks/generate';
import { type Api, ApiError, type Session } from './types';

export const MOCK_EMAIL = 'demo@example.com';
export const MOCK_PASSWORD = 'demo';

const SESSION_KEY = 'pi:mock-session';
const SESSION: Session = { userId: '00000000-0000-4000-8000-000000000001', email: MOCK_EMAIL };
/** A short wait, so loading states show up as they do against the real server. */
const LATENCY_MS = 150;

const listings = generateListings()
  .filter((row) => row.delisted_at === null)
  .sort((a, b) => (a.id < b.id ? -1 : 1));
const listeners = new Set<(session: Session | null) => void>();

function wait(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
}

function storedSession(): Session | null {
  try {
    return sessionStorage.getItem(SESSION_KEY) === '1' ? SESSION : null;
  } catch {
    return null;
  }
}

function setSession(session: Session | null) {
  try {
    if (session) {
      sessionStorage.setItem(SESSION_KEY, '1');
    } else {
      sessionStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Storage blocked: the session lasts until the page reloads.
  }
  for (const listener of listeners) {
    listener(session);
  }
}

function requireSession() {
  if (!storedSession()) {
    throw new ApiError('forbidden', 'Mock API called without a session');
  }
}

/** A plain picture per listing, drawn inline so mock mode needs no files. */
function coverUrl(path: string): string {
  let hash = 0;
  for (const char of path) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  const hue = hash % 360;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300">` +
    `<rect width="400" height="300" fill="hsl(${hue} 35% 80%)"/>` +
    `<rect x="120" y="90" width="160" height="150" fill="hsl(${hue} 30% 60%)"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const mockApi: Api = {
  async getSession() {
    return storedSession();
  },

  async signIn(email, password) {
    await wait();
    if (email.trim().toLowerCase() !== MOCK_EMAIL || password !== MOCK_PASSWORD) {
      throw new ApiError('invalid_credentials', 'Invalid login credentials');
    }
    setSession(SESSION);
  },

  async signOut() {
    setSession(null);
  },

  onAuthChange(callback) {
    listeners.add(callback);
    // Like supabase-js, report the current session once right after subscribing.
    queueMicrotask(() => {
      if (listeners.has(callback)) {
        callback(storedSession());
      }
    });
    return () => {
      listeners.delete(callback);
    };
  },

  async fetchRates() {
    await wait();
    requireSession();
    return MOCK_RATES;
  },

  async fetchSearchArea() {
    await wait();
    requireSession();
    return MOCK_SEARCH_AREA;
  },

  async fetchActiveListingsPage(afterId, limit) {
    await wait();
    requireSession();
    const start = afterId === null ? 0 : listings.findIndex((row) => row.id > afterId);
    const rows = start === -1 ? [] : listings.slice(start, start + limit);
    return { rows, count: afterId === null ? listings.length : null };
  },

  async signCoverUrls(paths) {
    await wait();
    requireSession();
    return paths.map((path) => ({ path, url: coverUrl(path) }));
  },
};
