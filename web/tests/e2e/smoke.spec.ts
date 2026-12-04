import { expect, test } from '@playwright/test';

test('the page renders with no console errors or failed requests', async ({ page }) => {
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
  // vite preview answers a missing path with index.html and status 200, so a missing image or
  // fetched file logs nothing: flag any error status and any non-document response that is HTML.
  page.on('response', (response) => {
    const type = response.request().resourceType();
    const isHtml = (response.headers()['content-type'] ?? '').startsWith('text/html');
    if (response.status() >= 400 || (type !== 'document' && isHtml)) {
      errors.push(`response: ${response.status()} ${type} ${response.url()}`);
    }
  });

  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});
