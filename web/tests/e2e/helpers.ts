import type { Page } from '@playwright/test';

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
    errors.push(`requestfailed: ${request.url()} (${request.failure()?.errorText})`);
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
  await page.evaluate(() =>
    (window as unknown as { __test: { whenIdle(): Promise<void> } }).__test.whenIdle(),
  );
}

export async function signIn(page: Page, email = MOCK_EMAIL, password = MOCK_PASSWORD) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}
