import { collectErrors, expect, signIn, test, whenIdle } from './helpers.ts';

test('the table shows 100 listings per page and keeps the page in the URL', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await signIn(page);
  await whenIdle(page);

  const table = page.getByRole('table');
  const pager = page.getByRole('navigation', { name: 'Pages' });
  await expect(table.locator('tbody tr')).toHaveCount(100);
  await expect(table.locator('caption')).toContainText('Listings 1 to 100 of 1.180');
  await expect(pager.getByText('Page 1 of 12')).toBeVisible();
  await expect(pager.getByRole('button', { name: 'Previous' })).toBeDisabled();

  // The page never scrolls sideways; on a phone the table scrolls inside its own box.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);

  // Prices are shown in pesos; a UF or dollar price keeps its published value next to it.
  const firstPrice = table.locator('tbody tr').first().locator('td').nth(1);
  await expect(firstPrice).toContainText('$1.285.491');
  await expect(firstPrice).toContainText('UF 31,00');

  await pager.getByRole('button', { name: 'Next' }).click();
  await expect(page).toHaveURL(/\?p=2$/);
  await expect(table.locator('caption')).toContainText('Listings 101 to 200 of 1.180');

  await page.reload();
  await whenIdle(page);
  await expect(pager.getByText('Page 2 of 12')).toBeVisible();

  await page.goBack();
  await expect(pager.getByText('Page 1 of 12')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a page past the end shows the last page', async ({ page }) => {
  await page.goto('/?p=99');
  await signIn(page);
  await whenIdle(page);

  const pager = page.getByRole('navigation', { name: 'Pages' });
  await expect(pager.getByText('Page 12 of 12')).toBeVisible();
  await expect(page.getByRole('table').locator('tbody tr')).toHaveCount(80);
  await expect(pager.getByRole('button', { name: 'Next' })).toBeDisabled();
});
