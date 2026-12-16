// The Api in mock mode (`npm run dev:mock`, end-to-end tests): synthetic data held in memory, one
// fixed account, no network. Loaded only through the dynamic import in api/index.ts, so a normal
// build contains none of it.
import {
  generateListingPage,
  generateListings,
  generatePriceHistory,
  generateSales,
  MOCK_RATES,
  MOCK_SEARCH_AREA,
} from '../mocks/generate';
import {
  type Api,
  ApiError,
  ID_PARTS,
  PICTURE_ID_PATTERN,
  type PictureSize,
  type Session,
  type UserStatePatch,
} from './types';

export const MOCK_EMAIL = 'demo@example.com';
export const MOCK_PASSWORD = 'demo';

const SESSION_KEY = 'pi:mock-session';
const SESSION: Session = { userId: '00000000-0000-4000-8000-000000000001', email: MOCK_EMAIL };
/** A short wait, so loading states show up as they do against the real server. */
const LATENCY_MS = 150;

/**
 * The kinds to leave out, as a JSON list of `rent-apartment`, `rent-house`, `sale-apartment` and
 * `sale-house`: a mode as it is while its listings are not loaded. It is read once, when the page
 * loads, so it is set before that (`addInitScript`).
 */
const EMPTY_KINDS_KEY = 'pi:mock-empty-kinds';

function emptyKinds(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(EMPTY_KINDS_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

/**
 * How many sales there are, when not the usual 600: the volume of the real ones is some 15,000.
 * Read once, when the page loads, as the kinds left out are.
 */
const SALES_KEY = 'pi:mock-sales';

function salesCount(): number | undefined {
  const count = Number(sessionStorage.getItem(SALES_KEY));
  return Number.isInteger(count) && count > 0 ? count : undefined;
}

/** The time it is for the database, when not the usual one: later, the listings are old. */
const NOW_KEY = 'pi:mock-now';

const leftOut = emptyKinds();
const everyListing = [...generateListings(), ...generateSales(salesCount())].filter(
  (row) => !leftOut.includes(`${row.operation}-${row.property_type}`),
);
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
/** Set by `window.__test.failNextPage()`: how many readings of a listing's page still fail. */
const FAIL_PAGES_KEY = 'pi:mock-fail-pages';
/** Set by `window.__test.failNextHistory()`: how many readings of a price history still fail. */
const FAIL_HISTORIES_KEY = 'pi:mock-fail-histories';
/** Set by `window.__test.failNextListings()`: how many loads of the listings still fail. */
const FAIL_LISTINGS_KEY = 'pi:mock-fail-listings';

/** True while the readings counted under `key` are to fail; each call uses one up. */
function takeForcedReadFailure(key: string): boolean {
  try {
    const left = Number(sessionStorage.getItem(key) ?? 0);
    if (left <= 1) {
      sessionStorage.removeItem(key);
    } else {
      sessionStorage.setItem(key, String(left - 1));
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

/**
 * A plain drawing per picture id, as an address that holds the drawing itself: mock mode asks
 * no server for a picture and needs no files. The colour follows the id, and the id is in the
 * drawing (its title, which is not drawn), so two pictures never have the same address. A
 * small one is 320 px wide and 4:3, like the portal's. A large one, which is a gallery's, is
 * 1000 px on its long side, and one in four is upright, as the pictures of a seller are: a
 * slide has to show those whole too. Null for what is not the id of a picture, as against the
 * portal's server: a wrong id shows no picture here either.
 */
function pictureUrl(id: string, size: PictureSize): string | null {
  if (!PICTURE_ID_PATTERN.test(id)) {
    return null;
  }
  let hash = 0;
  for (const char of id) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  const hue = hash % 360;
  const upright = size === 'large' && hash % 4 === 0;
  const long = size === 'small' ? 320 : 1000;
  const [width, height] = upright ? [long * 0.75, long] : [long, long * 0.75];
  const [w, h] = upright ? [30, 40] : [40, 30];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${w} ${h}">` +
    `<title>${id}</title>` +
    `<rect width="${w}" height="${h}" fill="hsl(${hue} 35% 80%)"/>` +
    `<rect x="${(w - 16) / 2}" y="${h - 21}" width="16" height="15" fill="hsl(${hue} 30% 60%)"/></svg>`;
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
    const now = sessionStorage.getItem(NOW_KEY);
    return now === null ? MOCK_RATES : { ...MOCK_RATES, now_cl: now, today_cl: now.slice(0, 10) };
  },

  async fetchSearchArea() {
    await wait();
    requireSession();
    return MOCK_SEARCH_AREA;
  },

  async fetchActiveListingsPage(operation, part, afterId, limit) {
    await wait();
    requireSession();
    // One part speaks for the whole load, which fails with it.
    if (part === ID_PARTS[0] && takeForcedReadFailure(FAIL_LISTINGS_KEY)) {
      throw new ApiError('network', 'Mock load failed on request');
    }
    const pattern = new RegExp(part);
    const all = listings.filter((row) => row.operation === operation && pattern.test(row.id));
    const start = afterId === null ? 0 : all.findIndex((row) => row.id > afterId);
    const rows = start === -1 ? [] : all.slice(start, start + limit);
    return { rows, count: afterId === null ? all.length : null };
  },

  async fetchListingsByIds(ids, operation) {
    await wait();
    requireSession();
    if (takeForcedReadFailure(FAIL_LISTINGS_KEY)) {
      throw new ApiError('network', 'Mock load failed on request');
    }
    return everyListing.filter(
      (row) => ids.includes(row.id) && (operation === null || row.operation === operation),
    );
  },

  async fetchListingPage(id) {
    await wait();
    requireSession();
    if (takeForcedReadFailure(FAIL_PAGES_KEY)) {
      throw new ApiError('network', 'Mock page failed on request');
    }
    const listing = everyListing.find((row) => row.id === id);
    return listing ? generateListingPage(listing) : null;
  },

  async fetchPriceHistory(id) {
    await wait();
    requireSession();
    if (takeForcedReadFailure(FAIL_HISTORIES_KEY)) {
      throw new ApiError('network', 'Mock price history failed on request');
    }
    const listing = everyListing.find((row) => row.id === id);
    return listing ? generatePriceHistory(listing) : [];
  },

  async fetchUserStatePage(afterId, limit) {
    await wait();
    requireSession();
    if (takeForcedReadFailure(FAIL_READS_KEY)) {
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

  pictureUrl,
};
