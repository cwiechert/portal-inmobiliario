import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { type BrowserContext, test as base, type Locator, type Page } from '@playwright/test';

export { expect, type Locator, type Page } from '@playwright/test';

const ASSETS = path.join(import.meta.dirname, 'assets');
const BASE_MAP_HOST = 'https://tiles.openfreemap.org';
const CORS = { 'access-control-allow-origin': '*' };

/**
 * Serves the base map from tests/e2e/assets: a blank style and the two glyph files the marker
 * labels use. Runs need no network and always draw the same thing. Anything else the map asks
 * that host for answers 404, which the error collector reports.
 */
async function routeBaseMap(context: BrowserContext) {
  await context.route(`${BASE_MAP_HOST}/**`, async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/styles/positron') {
      const body = await readFile(path.join(ASSETS, 'blank-style.json'));
      return route.fulfill({ body, contentType: 'application/json', headers: CORS });
    }
    const [, fontstack, range] = /^\/fonts\/([^/]+)\/(\d+-\d+)\.pbf$/.exec(pathname) ?? [];
    if (fontstack && range) {
      const file = path.join(ASSETS, 'fonts', decodeURIComponent(fontstack), `${range}.pbf`);
      const body = await readFile(file).catch(() => null);
      if (body) {
        return route.fulfill({ body, contentType: 'application/x-protobuf', headers: CORS });
      }
    }
    return route.fulfill({ status: 404, body: 'Not in tests/e2e/assets', headers: CORS });
  });
}

/**
 * Every spec imports `test` from here, so the base map is always the local one, in every tab of
 * the test's browser context.
 */
export const test = base.extend({
  context: async ({ context }, use) => {
    await routeBaseMap(context);
    await use(context);
  },
});

/** The parts of `window.__test` (src/app/testHook.ts) and of the MapLibre map the specs use. */
export type TestWindow = {
  __test: {
    whenIdle(): Promise<void>;
    featureCount(): Promise<number>;
    screenPoint(locKey: string): { x: number; y: number } | null;
    hoverLocation(locKey: string): void;
    clickLocation(locKey: string): void;
    /** Mock mode: the next write of a mark fails, once. */
    failNextWrite(): void;
    /** Mock mode: the next reading of the marks fails, and the one more try it gets. */
    failNextRead(): void;
    /** Mock mode: the next reading of a listing's page fails, and the one more try it gets. */
    failNextPage(): void;
    /** Mock mode: the next reading of a price history fails, and the one more try it gets. */
    failNextHistory(): void;
    /** Mock mode: the next load of the listings fails, and the one more try it gets. */
    failNextListings(): void;
    /** Mock mode: a mark made on another device, which the next reading of the marks brings. */
    markElsewhere(patch: { property_id: string; status: 'favorite' | 'discarded' | null }): void;
    map: {
      getZoom(): number;
      getCenter(): { lng: number; lat: number };
      getContainer(): HTMLElement;
      panBy(offset: [number, number], options: { duration: number }): void;
      jumpTo(options: { center: [number, number]; zoom: number }): void;
      project(lngLat: [number, number]): { x: number; y: number };
      getCanvas(): HTMLCanvasElement;
      getPaintProperty(layer: string, name: string): unknown;
      getSource(id: string): {
        getData(): Promise<{
          features: Array<{
            properties: Record<string, unknown>;
            geometry: { coordinates: [number, number] };
          }>;
        }>;
      };
      queryRenderedFeatures(options: { layers: string[] }): Array<{
        properties: Record<string, unknown>;
        geometry: { coordinates: [number, number] };
      }>;
    };
  };
};

export const MOCK_EMAIL = 'demo@example.com';
export const MOCK_PASSWORD = 'demo';

/**
 * Collects console errors, uncaught exceptions and failed requests. vite preview answers a
 * missing path with index.html and status 200, so a missing image or fetched file logs nothing:
 * any non-document response that is HTML counts as a failure too.
 */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(`console: ${message.text()} (${message.location().url})`);
    }
  });
  page.on('pageerror', (error) => {
    errors.push(`pageerror: ${error.message}`);
  });
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText;
    // A reload or navigation cancels the requests still in flight; that is not a failure.
    if (reason !== 'net::ERR_ABORTED') {
      errors.push(`requestfailed: ${request.url()} (${reason})`);
    }
  });
  page.on('response', (response) => {
    const type = response.request().resourceType();
    const isHtml = (response.headers()['content-type'] ?? '').startsWith('text/html');
    if (response.status() >= 400 || (type !== 'document' && isHtml)) {
      errors.push(`response: ${response.status()} ${type} ${response.url()}`);
    }
  });
  return errors;
}

/** Waits until the app has no query loading (window.__test, see src/app/testHook.ts). */
export async function whenIdle(page: Page) {
  // The hook is installed by a dynamic import, so it may not exist yet right after page load.
  await page.waitForFunction(() => 'whenIdle' in ((window as { __test?: object }).__test ?? {}));
  await page.evaluate(() => (window as unknown as TestWindow).__test.whenIdle());
}

/** Signs in with the mock account and waits until the listings and the map are drawn. */
export async function openApp(page: Page, url = '/') {
  await page.goto(url);
  await signIn(page);
  await whenIdle(page);
}

/** Moves the map without animation and waits until it is drawn. */
export async function jumpTo(page: Page, center: [number, number], zoom: number) {
  await page.evaluate((view) => (window as unknown as TestWindow).__test.map.jumpTo(view), {
    center,
    zoom,
  });
  await whenIdle(page);
}

/** Where a location's marker is on the page, for the mouse. */
export async function markerPoint(page: Page, locKey: string) {
  const point = await page.evaluate(
    (key) => (window as unknown as TestWindow).__test.screenPoint(key),
    locKey,
  );
  if (!point) {
    throw new Error(`No map point for ${locKey}`);
  }
  return point;
}

/** The hovered and the selected marker the map is drawing, as `state:key`. */
export async function highlighted(page: Page) {
  return page.evaluate(() => {
    const { map } = (window as unknown as TestWindow).__test;
    const drawn = map
      .queryRenderedFeatures({ layers: ['loc-active'] })
      .map(({ properties }) => `${properties.state}:${properties.key}`);
    return [...new Set(drawn)].sort();
  });
}

/**
 * The side panel: the results, or the selected listing or building. The exact name, because
 * "Map of listings" and "Listings at this location" are regions too.
 */
export function sidePanel(page: Page) {
  return page.getByRole('region', { name: 'Listings', exact: true });
}

/**
 * The heading of the results, with how many listings there are: in the bar at the top, and on a
 * phone over the list.
 */
export function count(page: Page) {
  return page.locator('[data-results-count]');
}

/** Opens what the bar keeps under "Account": who is signed in, the export and the way out. */
export async function openAccount(page: Page) {
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  return page.getByRole('dialog', { name: 'Account' });
}

/** The rows on screen: of the results, or of a building's list when that is open. */
export function rows(page: Page) {
  return sidePanel(page).locator('[data-row]:visible');
}

/** The listing ids of the rows on screen, in order. */
export function rowIds(page: Page) {
  return rows(page).evaluateAll((items) =>
    items.map((item) => item.getAttribute('data-row') ?? ''),
  );
}

/** The ids of the rows of a box that scrolls which are in sight from top to bottom, in order. */
export function rowsInSight(box: Locator) {
  return box.evaluate((element) => {
    const frame = element.getBoundingClientRect();
    return [...element.querySelectorAll('[data-row]')]
      .filter((item) => {
        const { top, bottom } = item.getBoundingClientRect();
        return top >= frame.top && bottom <= frame.bottom;
      })
      .map((item) => item.getAttribute('data-row') ?? '');
  });
}

/** One of the two modes in the header: the rents, or the sales. */
export function mode(page: Page, name: 'Rent' | 'Sale') {
  return page
    .getByRole('radiogroup', { name: 'Rent or sale' })
    .getByRole('radio', { name, exact: true });
}

export async function chooseMode(page: Page, name: 'Rent' | 'Sale') {
  await mode(page, name).click();
}

/**
 * The window gets the focus back, as when the user returns to the tab: the marks are read
 * again, for what another device may have changed.
 */
export async function returnToTab(page: Page) {
  await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
  await whenIdle(page);
}

/**
 * The query of the address as an object. The address is written a moment after the app changes
 * (nuqs batches its updates), so read it with `expect.poll`.
 */
export function query(page: Page) {
  return Object.fromEntries(new URL(page.url()).searchParams);
}

export async function signIn(page: Page, email = MOCK_EMAIL, password = MOCK_PASSWORD) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

/** The id of the picture a mock `img` shows: the drawing in its address holds it as its title. */
export function pictureId(img: Locator) {
  return img.evaluate(
    (element) =>
      /<title>(.+)<\/title>/.exec(decodeURIComponent((element as HTMLImageElement).src))?.[1],
  );
}
