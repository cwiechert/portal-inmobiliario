import {
  collectErrors,
  expect,
  type Page,
  query,
  rowIds,
  rows,
  signIn,
  test,
  whenIdle,
} from './helpers.ts';

// Mock mode: 1,200 synthetic listings, 20 of them delisted and 3 outliers hidden until asked for.
const ACTIVE = '1.177 of 1.180 active listings';

/**
 * The browser storage entries that hold signed cover URLs: the app saved them while it showed
 * the stored covers, and saves none now that the pictures come from the portal.
 */
function savedCoverUrls(page: Page) {
  return page.evaluate(() =>
    Object.keys(localStorage).filter((key) => key.startsWith('pi:cover-urls:')),
  );
}

test('a wrong password shows an error and stays on the login page', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');

  await signIn(page, 'demo@example.com', 'wrong');

  await expect(page.getByRole('alert')).toHaveText('Wrong email or password.');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  expect(errors).toEqual([]);
});

test('login keeps the URL, survives a reload, and logout ends the session', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?v=table&id=MOCK000005');

  await signIn(page);
  await whenIdle(page);

  // The view state in the URL was there before login and is still there after it: the table
  // view, with that listing open under the small map (the table adds the page of its row).
  await expect.poll(() => query(page)).toMatchObject({ v: 'table', id: 'MOCK000005' });
  await expect(page.getByRole('region', { name: 'Table of listings' })).toBeVisible();
  const selected = page
    .getByRole('region', { name: 'Selection', exact: true })
    .getByText('MOCK000005');
  await expect(selected).toBeVisible();

  await page.reload();
  await expect(selected).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  expect(errors).toEqual([]);
});

// For one release only: it goes with `removeSavedCoverUrls` (src/lib/storage.ts).
test('the signed cover URLs an earlier version saved go when the app starts', async ({ page }) => {
  // Put there before any script of the page runs, as the version before left them.
  await page.addInitScript(() => {
    localStorage.setItem('pi:cover-urls:v1:mock:00000000-0000-4000-8000-000000000001', '{}');
  });
  await page.goto('/');

  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  expect(await savedCoverUrls(page)).toEqual([]);

  // Nor does the app save any once the listings show, with their pictures.
  await signIn(page);
  await whenIdle(page);
  await expect(rows(page).first().locator('img')).toBeVisible();
  expect(await savedCoverUrls(page)).toEqual([]);
});

test('opening a listing adds one history entry, and Back or Close removes it', async ({ page }) => {
  await page.goto('/');
  await signIn(page);
  await whenIdle(page);

  const [first, second, third] = await rowIds(page);
  await rows(page).nth(0).click();
  await expect(page).toHaveURL(new RegExp(`\\?id=${first}$`));
  await page.getByRole('button', { name: 'Next listing' }).click();
  await expect(page).toHaveURL(new RegExp(`\\?id=${second}$`));

  // Switching listings replaced the entry, so one Back closes the panel.
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText(ACTIVE)).toBeVisible();

  // Close goes back over the entry that opening pushed, so no duplicate entry is left behind:
  // Forward reopens the listing.
  await rows(page).nth(2).click();
  await expect(page).toHaveURL(new RegExp(`\\?id=${third}$`));
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goForward();
  await expect(page).toHaveURL(new RegExp(`\\?id=${third}$`));
});

test('a blank id in the URL is no selection', async ({ page }) => {
  await page.goto('/?id=');
  await signIn(page);
  await whenIdle(page);
  await expect(page.getByText(ACTIVE)).toBeVisible();
  await expect(rows(page)).toHaveCount(100);
});
