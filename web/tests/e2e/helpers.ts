import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { test as base, type Page } from '@playwright/test';

export { expect } from '@playwright/test';

const ASSETS = path.join(import.meta.dirname, 'assets');
const BASE_MAP_HOST = 'https://tiles.openfreemap.org';
const CORS = { 'access-control-allow-origin': '*' };

/**
 * Serves the base map from tests/e2e/assets: a blank style and the two glyph files the marker
 * labels use. Runs need no network and always draw the same thing. Anything else the map asks
 * that host for answers 404, which the error collector reports.
 */
async function routeBaseMap(page: Page) {
  await page.route(`${BASE_MAP_HOST}/**`, async (route) => {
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

/** Every spec imports `test` from here, so the base map is always the local one. */
export const test = base.extend({
  page: async ({ page }, use) => {
    await routeBaseMap(page);
    await use(page);
  },
});

/** The parts of `window.__test` (src/app/testHook.ts) and of the MapLibre map the specs use. */
export type TestWindow = {
  __test: {
    whenIdle(): Promise<void>;
    featureCount(): Promise<number>;
    map: {
      getZoom(): number;
      jumpTo(options: { center: [number, number]; zoom: number }): void;
      project(lngLat: [number, number]): { x: number; y: number };
      getCanvas(): HTMLCanvasElement;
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

export async function signIn(page: Page, email = MOCK_EMAIL, password = MOCK_PASSWORD) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}
