import { collectErrors, expect, signIn, test, whenIdle } from './helpers.ts';

// Mock mode: 1,200 synthetic listings, 20 of them delisted.
const ACTIVE = '1.180 active listings';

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
  await expect(page.getByText(ACTIVE)).toBeVisible();
  await whenIdle(page);

  // The view state in the URL was there before login and is still there after it.
  expect(new URL(page.url()).search).toBe('?v=table&id=MOCK000005');
  const selected = page.getByRole('region', { name: 'Selected listing' });
  await expect(selected.getByRole('heading', { level: 2 })).toBeVisible();

  await page.reload();
  await expect(page.getByText(ACTIVE)).toBeVisible();
  await expect(selected.getByRole('heading', { level: 2 })).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('opening a listing adds one history entry, and Back or Close removes it', async ({ page }) => {
  await page.goto('/');
  await signIn(page);
  await whenIdle(page);

  const rows = page.getByRole('table').getByRole('button');
  await rows.nth(0).click();
  await expect(page).toHaveURL(/\?id=MOCK000001$/);
  await rows.nth(1).click();
  await expect(page).toHaveURL(/\?id=MOCK000002$/);

  // Switching listings replaced the entry, so one Back closes the panel.
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByText('Choose a listing on the map or in the table to open it.'),
  ).toBeVisible();

  // Close goes back over the entry that opening pushed, so no duplicate entry is left behind:
  // Forward reopens the listing.
  await rows.nth(2).click();
  await expect(page).toHaveURL(/\?id=MOCK000003$/);
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goForward();
  await expect(page).toHaveURL(/\?id=MOCK000003$/);
});

test('a blank id in the URL is no selection', async ({ page }) => {
  await page.goto('/?id=');
  await signIn(page);
  await whenIdle(page);
  await expect(
    page.getByText('Choose a listing on the map or in the table to open it.'),
  ).toBeVisible();
});
