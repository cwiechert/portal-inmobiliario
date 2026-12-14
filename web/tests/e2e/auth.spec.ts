import {
  collectErrors,
  count,
  expect,
  openAccount,
  query,
  rowIds,
  rows,
  signIn,
  test,
  whenIdle,
} from './helpers.ts';

// Mock mode: 1,200 synthetic listings, 20 of them delisted and 3 outliers hidden until asked for.
const ACTIVE = '1.177 homes for rent of 1.180 active listings';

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

  const account = await openAccount(page);
  await expect(account).toContainText('Signed in as demo@example.com');
  await account.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  expect(errors).toEqual([]);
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
  await expect(count(page)).toHaveText(ACTIVE);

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
  await expect(count(page)).toHaveText(ACTIVE);
  await expect(rows(page)).toHaveCount(100);
});
