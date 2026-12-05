import {
  collectErrors,
  expect,
  openApp,
  rowIds,
  rows,
  sidePanel,
  test,
  whenIdle,
} from './helpers.ts';

// Mock mode: 1,180 active listings; 3 of them are outliers, hidden until asked for.

test('the list shows 100 listings per page and keeps the page in the URL', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);

  const panel = sidePanel(page);
  const pager = page.getByRole('navigation', { name: 'Pages' });
  await expect(rows(page)).toHaveCount(100);
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText(
    '1.177 of 1.180 active listings',
  );
  await expect(panel.getByText('Listings 1 to 100', { exact: true })).toBeVisible();
  await expect(pager.getByText('Page 1 of 12')).toBeVisible();
  await expect(pager.getByRole('button', { name: 'Previous' })).toBeDisabled();

  // The page never scrolls sideways, on a phone either.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);

  // The newest listing comes first. Prices are shown in pesos; a UF or dollar price keeps its
  // published value next to it.
  const first = rows(page).first();
  await expect(first).toContainText('Listed today');
  await expect(first).toContainText('$1.244.024');
  await expect(first).toContainText('UF 30,00');
  await expect(first).toContainText('2 bd \u00b7 3 ba \u00b7 64 m\u00b2');
  await expect(first).toContainText('$19.438/m\u00b2');

  await pager.getByRole('button', { name: 'Next' }).click();
  await expect(page).toHaveURL(/\?p=2$/);
  await expect(panel.getByText('Listings 101 to 200', { exact: true })).toBeVisible();

  await page.reload();
  await whenIdle(page);
  await expect(pager.getByText('Page 2 of 12')).toBeVisible();

  await page.goBack();
  await expect(pager.getByText('Page 1 of 12')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a page past the end shows the last page', async ({ page }) => {
  await openApp(page, '/?p=99');

  const pager = page.getByRole('navigation', { name: 'Pages' });
  await expect(pager.getByText('Page 12 of 12')).toBeVisible();
  await expect(rows(page)).toHaveCount(77);
  await expect(pager.getByRole('button', { name: 'Next' })).toBeDisabled();
});

test('every row shows its cover picture', async ({ page }) => {
  await openApp(page);

  // Covers are signed in one batch after the listings load; a row downloads its own when it
  // comes near the screen.
  const cover = rows(page).first().locator('img');
  await expect(cover).toBeVisible();
  await expect
    .poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
});

test('the keyboard walks the rows, opens a listing and comes back to its row', async ({ page }) => {
  await openApp(page);

  const list = rows(page);
  await list.first().focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(list.nth(2)).toBeFocused();
  await page.keyboard.press('End');
  await expect(list.nth(99)).toBeFocused();
  await page.keyboard.press('Home');
  await expect(list.first()).toBeFocused();

  const [, second] = await rowIds(page);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`\\?id=${second}$`));
  await expect(sidePanel(page).getByRole('heading', { level: 2 })).toBeVisible();

  // Esc closes the panel and the keyboard is back on the row it came from.
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/$/);
  await expect(list.nth(1)).toBeFocused();
});
