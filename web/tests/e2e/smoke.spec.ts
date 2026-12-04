import { expect, test } from '@playwright/test';
import { collectErrors } from './helpers.ts';

test('the page renders with no console errors or failed requests', async ({ page }) => {
  const errors = collectErrors(page);

  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});
