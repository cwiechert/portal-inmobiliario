import {
  chooseMode,
  collectErrors,
  count,
  expect,
  openApp,
  type Page,
  query,
  rowIds,
  sidePanel,
  type TestWindow,
  test,
  whenIdle,
} from './helpers.ts';

// How the price of a listing has moved (design amendment 30): its history in the panel, and the
// price cut as a tag and as a filter. Mock mode: 40 rents and 14 sales have changed their price.
// MOCK000149 came down from $1.724.800 to $1.390.000 and then rose to $1.540.000, 10,7% under
// its highest; SALE100041 went from UF 5.370 to UF 4.750; MOCK000061 never changed.

const details = (page: Page) => page.getByRole('region', { name: 'Listing details' });
const title = (page: Page) =>
  details(page).getByRole('heading', { name: 'Price history', exact: true });
const steps = (page: Page) =>
  details(page).getByRole('list', { name: 'Price history' }).getByRole('listitem');
const line = (page: Page) => details(page).locator('[data-price-line]');
/** A fact of the panel: its name and what it says. */
const fact = (page: Page, name: string) =>
  details(page)
    .getByRole('term')
    .filter({ hasText: new RegExp(`^${name}$`) })
    .locator('xpath=following-sibling::dd[1]');

const filters = (page: Page) => page.getByRole('search', { name: 'Filters' });
const cut = (page: Page, percent: number) =>
  filters(page).getByRole('button', { name: new RegExp(`^Price cut of ${percent} % or more, `) });
/** `↓ 10 %` on a row or on a panel; a screen reader hears `Price cut 10 %`. */
const tag = (page: Page, percent: number) => sidePanel(page).getByText(`Price cut ${percent} %`);

test('shows every price a listing has had, the newest first', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page, '/?id=MOCK000149');
  await expect(title(page)).toBeVisible();
  await expect(line(page)).toBeVisible();
  await expect(steps(page)).toHaveText([
    '01-12-2026Up 10,8 %$1.540.000',
    '30-11-2026Down 19,4 %$1.390.000',
    '30-11-2026First seen$1.724.800',
  ]);
  // Its price is the total of the month; the history is of the rent alone, and says so.
  await expect(details(page)).toContainText('The rent as published, without common expenses.');
  await expect(tag(page, 10)).toBeVisible();
  await expect(fact(page, 'Price change')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('says since when a price has not changed, and nothing of a project', async ({ page }) => {
  await openApp(page, '/?id=MOCK000061');
  await expect(fact(page, 'Price change')).toHaveText('None since 30-11-2026');
  await expect(title(page)).toHaveCount(0);

  await page.goto('/?id=MOCK000213');
  await whenIdle(page);
  await expect(fact(page, 'Last seen')).toBeVisible();
  await expect(fact(page, 'Price change')).toHaveCount(0);
  await expect(title(page)).toHaveCount(0);
});

test('writes the history of a sale in UF', async ({ page }) => {
  await openApp(page, '/?op=sale&id=SALE100041');
  await expect(steps(page)).toHaveText([
    '04-12-2026Down 11,5 %UF 4.750',
    '03-12-2026First seenUF 5.370',
  ]);
  await expect(details(page)).not.toContainText('The rent as published');
  await expect(tag(page, 11)).toBeVisible();
});

test('says when the history does not load, and asks for it again', async ({ page }) => {
  await openApp(page, '/?q=MOCK000149');
  await page.evaluate(() => (window as unknown as TestWindow).__test.failNextHistory());
  await sidePanel(page).locator('[data-row="MOCK000149"]').click();
  const retry = details(page).getByRole('button', { name: 'Retry' });
  await expect(retry).toBeVisible();
  await expect(details(page).getByRole('alert')).toContainText('It could not be loaded.');
  await expect(steps(page)).toHaveCount(0);
  const note = details(page).getByRole('textbox', { name: 'Note' });
  await note.scrollIntoViewIfNeeded();
  const before = await note.boundingBox();

  // The button goes away as it is pressed: the focus stays next to it. What is under the
  // history keeps its place when it comes.
  await retry.focus();
  await page.keyboard.press('Enter');
  await expect(title(page)).toBeFocused();
  await expect(steps(page)).toHaveCount(3);
  expect(await note.boundingBox()).toEqual(before);
});

test('keeps the listings with a price cut, as their tags say it', async ({ page }) => {
  await openApp(page);
  await expect(cut(page, 1)).toHaveAccessibleName(/, 29 listings$/);
  await expect(cut(page, 5)).toHaveAccessibleName(/, 24 listings$/);
  await expect(cut(page, 10)).toHaveAccessibleName(/, 1 listing$/);

  await cut(page, 5).click();
  await expect(count(page)).toHaveText('24 homes for rent of 1.180 active listings');
  await expect.poll(() => query(page)).toEqual({ cut: '5' });
  await expect(cut(page, 5)).toHaveAttribute('aria-pressed', 'true');
  // Every row says by how much, and none less than was asked for.
  const said = await sidePanel(page).locator('[data-row]').allInnerTexts();
  const cuts = said.map((text) => Number(/Price cut\s+(\d+) %/.exec(text)?.[1]));
  expect(cuts).toHaveLength(24);
  expect(Math.min(...cuts)).toBe(5);

  // One choice takes the place of the other, and lets go when it is pressed again.
  await cut(page, 10).click();
  await expect(count(page)).toHaveText('1 home for rent of 1.180 active listings');
  expect(await rowIds(page)).toEqual(['MOCK000149']);
  await cut(page, 10).click();
  await expect(count(page)).toHaveText('1.177 homes for rent of 1.180 active listings');
});

test('keeps the filter in the other mode, and in the table', async ({ page }) => {
  await openApp(page, '/?cut=5');
  await chooseMode(page, 'Sale');
  await whenIdle(page);
  await expect(count(page)).toHaveText('9 homes for sale of 600 active listings');
  await expect.poll(() => query(page)).toEqual({ op: 'sale', cut: '5' });

  await page.goto('/?cut=5&v=table');
  await whenIdle(page);
  const table = page.getByRole('region', { name: 'Table of listings' });
  await expect(table.locator('[data-row]')).toHaveCount(24);
  await expect(table.getByText('Price cut')).toHaveCount(24);
  // The words for a screen reader do not make the page longer than the window.
  const extra = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  expect(extra).toBe(0);
});

test('compares the changes of the price, but for a project', async ({ page }) => {
  await openApp(page, '/?cmp=MOCK000149,MOCK000061,MOCK000213');
  const dialog = page.getByRole('dialog', { name: 'Comparison of 3 listings' });
  const changes = dialog
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: 'Price change', exact: true }) })
    .getByRole('cell');
  await expect(changes).toHaveText([/^Up 10,8 % on 01-dic/, 'None seen', '—']);
  await expect(dialog.getByText('Price cut 10 %')).toBeVisible();
});
