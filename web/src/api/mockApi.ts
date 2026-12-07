// The Api in mock mode (`npm run dev:mock`, end-to-end tests): synthetic data held in memory, one
// fixed account, no network. Loaded only through the dynamic import in api/index.ts, so a normal
// build contains none of it.
import { generateListings, MOCK_RATES, MOCK_SEARCH_AREA } from '../mocks/generate';
import { type Api, ApiError, type Session, type UserStatePatch } from './types';

export const MOCK_EMAIL = 'demo@example.com';
export const MOCK_PASSWORD = 'demo';

const SESSION_KEY = 'pi:mock-session';
const SESSION: Session = { userId: '00000000-0000-4000-8000-000000000001', email: MOCK_EMAIL };
/** A short wait, so loading states show up as they do against the real server. */
const LATENCY_MS = 150;

const everyListing = generateListings();
const listings = everyListing
  .filter((row) => row.delisted_at === null)
  .sort((a, b) => (a.id < b.id ? -1 : 1));

type Mark = { property_id: string; status: 'favorite' | 'discarded' | null; note: string | null };

const MARKS_KEY = 'pi:mock-user-state';
/** Set by `window.__test.failNextWrite()` (app/testHook.ts): the next write fails, once. */
const FAIL_NEXT_WRITE_KEY = 'pi:mock-fail-next-write';

/**
 * Set by `window.__test.markElsewhere()`: marks made with the same account on another device.
 * The next reading of the marks brings them.
 */
const ELSEWHERE_KEY = 'pi:mock-marked-elsewhere';

/**
 * What the account starts with: three favourites that are no longer listed, one of them with a
 * note. None of them is active, so the everyday view shows what it showed before there were marks.
 */
function seededMarks(): Mark[] {
  const [first, second, third] = everyListing.filter((row) => row.delisted_at !== null);
  const favourite = (row: { id: string } | undefined, note: string | null): Mark[] =>
    row ? [{ property_id: row.id, status: 'favorite', note }] : [];
  return [
    ...favourite(first, null),
    ...favourite(second, 'Ask whether it is still free'),
    ...favourite(third, null),
  ];
}

// Kept in the tab like the session, so a reload shows what was saved; in memory when the
// storage is blocked.
let marks: Mark[] | null = null;

function readMarks(): Mark[] {
  if (marks === null) {
    try {
      const saved = sessionStorage.getItem(MARKS_KEY);
      marks = saved === null ? seededMarks() : (JSON.parse(saved) as Mark[]);
    } catch {
      marks = seededMarks();
    }
  }
  return marks;
}

function writeMark(patch: UserStatePatch) {
  const current = readMarks();
  const before = current.find((mark) => mark.property_id === patch.property_id);
  const after: Mark = { status: null, note: null, ...before, ...patch };
  marks = [...current.filter((mark) => mark !== before), after].sort((a, b) =>
    a.property_id < b.property_id ? -1 : 1,
  );
  try {
    sessionStorage.setItem(MARKS_KEY, JSON.stringify(marks));
  } catch {
    // Storage blocked: the marks last until the page reloads.
  }
}

/** Writes the marks that `markElsewhere()` left, as a reading of the server would bring them. */
function takeMarksFromElsewhere() {
  try {
    const waiting = sessionStorage.getItem(ELSEWHERE_KEY);
    sessionStorage.removeItem(ELSEWHERE_KEY);
    for (const patch of JSON.parse(waiting ?? '[]') as UserStatePatch[]) {
      writeMark(patch);
    }
  } catch {
    // Storage blocked: nothing can have been left there.
  }
}

/** Set by `window.__test.failNextRead()`: how many readings of the marks still fail. */
const FAIL_READS_KEY = 'pi:mock-fail-reads';

/** True while readings of the marks are to fail; each call uses one up. */
function takeForcedReadFailure(): boolean {
  try {
    const left = Number(sessionStorage.getItem(FAIL_READS_KEY) ?? 0);
    if (left <= 1) {
      sessionStorage.removeItem(FAIL_READS_KEY);
    } else {
      sessionStorage.setItem(FAIL_READS_KEY, String(left - 1));
    }
    return left > 0;
  } catch {
    return false;
  }
}

/** True once after `failNextWrite()` was called. */
function takeForcedFailure(): boolean {
  try {
    const forced = sessionStorage.getItem(FAIL_NEXT_WRITE_KEY) !== null;
    sessionStorage.removeItem(FAIL_NEXT_WRITE_KEY);
    return forced;
  } catch {
    return false;
  }
}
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

  async fetchListingsByIds(ids) {
    await wait();
    requireSession();
    return everyListing.filter((row) => ids.includes(row.id));
  },

  async fetchUserStatePage(afterId, limit) {
    await wait();
    requireSession();
    if (takeForcedReadFailure()) {
      throw new ApiError('network', 'Mock read failed on request');
    }
    if (afterId === null) {
      takeMarksFromElsewhere();
    }
    const all = readMarks();
    const start = afterId === null ? 0 : all.findIndex((mark) => mark.property_id > afterId);
    const rows = start === -1 ? [] : all.slice(start, start + limit);
    return { rows, count: afterId === null ? all.length : null };
  },

  async upsertUserState(patch) {
    await wait();
    requireSession();
    if (takeForcedFailure()) {
      throw new ApiError('network', 'Mock write failed on request');
    }
    writeMark(patch);
  },

  async signCoverUrls(paths) {
    await wait();
    requireSession();
    return paths.map((path) => ({ path, url: coverUrl(path) }));
  },
};
