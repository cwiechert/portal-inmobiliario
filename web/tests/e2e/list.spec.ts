import {
  collectErrors,
  count,
  expect,
  openApp,
  type Page,
  pictureId,
  rowIds,
  rows,
  sidePanel,
  type TestWindow,
  test,
  whenIdle,
} from './helpers.ts';

// Mock mode: 1,180 active listings; 3 of them are outliers, hidden until asked for. Nine in ten
// state their common expenses, which are part of the price.

test('the list shows 100 listings per page and keeps the page in the URL', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);

  const panel = sidePanel(page);
  const pager = page.getByRole('navigation', { name: 'Pages' });
  await expect(rows(page)).toHaveCount(100);
  await expect(count(page)).toHaveText('1.177 homes for rent of 1.180 active listings');
  await expect(pager.getByText('Page 1 of 12')).toBeVisible();
  await expect(pager.getByRole('button', { name: 'Previous' })).toBeDisabled();

  // The page never scrolls sideways.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);

  // The newest listing comes first. Its price is in pesos, the rent plus the common expenses;
  // next to it the two parts, the rent as it was published (UF 30,00 are $1.244.024).
  const first = rows(page).first();
  await expect(first).toContainText('Today');
  await expect(first).toContainText('$1.377.024 UF 30,00 + $133.000');
  await expect(first).toContainText('2 bd \u00b7 3 ba \u00b7 64 m\u00b2');
  // On that price too: $1.377.024 over 64 square metres.
  await expect(first).toContainText('$21.516/m\u00b2');

  await pager.getByRole('button', { name: 'Next' }).click();
  await expect(page).toHaveURL(/\?p=2$/);
  await expect(pager.getByText('Page 2 of 12')).toBeVisible();

  await page.reload();
  await whenIdle(page);
  await expect(pager.getByText('Page 2 of 12')).toBeVisible();

  await page.goBack();
  await expect(pager.getByText('Page 1 of 12')).toBeVisible();
  // Under the order and the pager is what the view hides; while that is nothing, the rows of
  // the page.
  await expect(panel.getByText('3 outliers hidden')).toBeVisible();
  await expect(panel.getByText('Listings 1 to 100', { exact: true })).toHaveCount(0);
  await page.goto('/?type=house');
  await whenIdle(page);
  await expect(count(page)).toHaveText('116 houses for rent of 1.180 active listings');
  await expect(panel.getByText('Listings 1 to 100', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a row and its panel show the rent plus the common expenses, or say there are none', async ({
  page,
}) => {
  await openApp(page);
  const panel = sidePanel(page);
  const row = (id: string) => panel.locator(`[data-row="${id}"]`);

  // The price, then what it is made of: the rent as it was published, in UF or in dollars,
  // or in pesos, plus the common expenses.
  await expect(row('MOCK000118')).toContainText('$1.377.024 UF 30,00 + $133.000');
  await expect(row('MOCK000195')).toContainText('$1.279.000 $1.070.000 + $209.000');
  await expect(row('MOCK000230')).toContainText('$1.235.710 US$1.100 + $107.000');
  // In a row the two parts stay on the line of the price.
  await expect(row('MOCK000195').getByText('$1.070.000 + $209.000', { exact: true })).toHaveCSS(
    'display',
    'inline',
  );
  // The price per square metre is on the same price: $1.279.000 over 66 of them.
  await expect(row('MOCK000195')).toContainText('$19.379/m\u00b2');
  // A listing that states no common expenses shows its rent, and says so.
  await expect(row('MOCK000348')).toContainText('$3.470.000 rent only');
  await expect(row('MOCK000348')).toContainText('$22.680/m\u00b2');
  await expect(row('MOCK000017')).toContainText('$1.534.296 UF 37,00 \u00b7 rent only');

  // With all that, every row keeps its three lines. 81 px: the cover (60), the row's padding
  // (20) and its hairline (1). A fourth line, or a line that wraps, makes a row higher.
  const heights = await rows(page).evaluateAll((items) =>
    items.map((item) => Math.round(item.getBoundingClientRect().height)),
  );
  expect(heights).toHaveLength(100);
  expect(new Set(heights)).toEqual(new Set([81]));

  // The panel of a listing says it in full, under the price, and keeps the rate of the day.
  await row('MOCK000118').click();
  await expect(page).toHaveURL(/\?id=MOCK000118$/);
  await expect(panel).toContainText('$1.377.024 per month');
  await expect(panel).toContainText('Rent $1.244.024 + common expenses $133.000');
  await expect(panel).toContainText('Published at UF 30,00 \u00b7 UF of 04-12-2026: $41.467,45');
  // The facts are the first list of the panel; the second is what the listing's page states.
  const facts = panel.locator('dl').first();
  await expect(facts).toContainText('$21.516/m\u00b2');
  await page.keyboard.press('Escape');

  await row('MOCK000348').click();
  await expect(page).toHaveURL(/\?id=MOCK000348$/);
  await expect(panel).toContainText('$3.470.000 per month');
  await expect(panel).toContainText('No common expenses added: the price is the rent alone.');
  await expect(panel).not.toContainText('+ common expenses');
  await expect(facts).toContainText('$22.680/m\u00b2');
  await page.keyboard.press('Escape');

  // A rent in UF without common expenses: both lines, one after the other.
  await row('MOCK000017').click();
  await expect(page).toHaveURL(/\?id=MOCK000017$/);
  await expect(panel).toContainText('No common expenses added: the price is the rent alone.');
  await expect(panel).toContainText('Published at UF 37,00 \u00b7 UF of 04-12-2026: $41.467,45');
});

/** The open listing. The list it covers stays in the page, with tags and prices of its own. */
const details = (page: Page) => page.getByRole('region', { name: 'Listing details' });

test('a house says so, and opens with its built area and the land its page states', async ({
  page,
}) => {
  await openApp(page, '/?type=house');
  const row = sidePanel(page).locator('[data-row="MOCK000297"]');
  const facts = details(page).locator('dl').first();
  // The value next to a name of the facts.
  const fact = (name: string) =>
    facts.locator('div', { has: page.getByText(name, { exact: true }) }).locator('dd');
  await expect(row.getByText('House', { exact: true })).toBeVisible();
  await expect(row).toContainText('3 bd \u00b7 3 ba \u00b7 110 m\u00b2');

  await row.click();
  await expect(page).toHaveURL(/id=MOCK000297$/);
  await expect(details(page).getByText('House', { exact: true })).toBeVisible();
  await expect(fact('Built area')).toHaveText('110 m\u00b2');
  await expect(fact('Land')).toHaveText('196 m\u00b2');
  // On the built area, not on the land: $2.616.000 over 110 square metres.
  await expect(fact('Price per m\u00b2')).toHaveText('$23.782/m\u00b2');
  await expect(facts).not.toContainText('Total area');

  // One whose page states no land, and whose card gave none.
  await page.goto('/?id=MOCK000080');
  await whenIdle(page);
  await expect(fact('Built area')).toHaveText('61 m\u00b2');
  await expect(fact('Land')).toHaveText('\u2014');

  // One whose card gave its land and no built area: there is no price per square metre, since
  // the land is no area to live in. Its page, once read, has the last word on the land.
  await page.goto('/?id=MOCK000357');
  await whenIdle(page);
  await expect(fact('Built area')).toHaveText('\u2014');
  await expect(fact('Land')).toHaveText('177 m\u00b2');
  await expect(fact('Price per m\u00b2')).toHaveText('\u2014');

  // Until that page answers, or when it fails, the land is the one of the card.
  await page.goto('/?q=MOCK000357');
  await whenIdle(page);
  await page.evaluate(() => (window as unknown as TestWindow).__test.failNextPage());
  await rows(page).first().click();
  await expect(details(page)).toContainText('The rest of this listing could not be loaded.');
  await expect(fact('Land')).toHaveText('128 m\u00b2');

  // An apartment keeps its two areas.
  await page.goto('/?id=MOCK000118');
  await whenIdle(page);
  await expect(fact('Useful area')).toHaveText('64 m\u00b2');
  await expect(fact('Total area')).toHaveText('72 m\u00b2');
  await expect(facts).not.toContainText('Land');
});

test('common expenses that are stated but not in the price stay among the specifications', async ({
  page,
}) => {
  // A house of $1.410.000 whose page states $15.000: about 1% of the rent, too little to count.
  await openApp(page, '/?id=MOCK000160');
  const specs = details(page).locator('dl').nth(1);
  await expect(details(page)).toContainText('$1.410.000 per month');
  await expect(details(page)).toContainText(
    'No common expenses added: the price is the rent alone.',
  );
  await expect(
    specs.locator('div', { has: page.getByText('Gastos comunes', { exact: true }) }).locator('dd'),
  ).toHaveText('15.000 CLP');
});

/** Windows draws a scrollbar of 15 px that this browser does not: the rows give it up here. */
const withScrollbarRoom = (page: Page) =>
  page.addStyleTag({ content: '[data-rows] { padding-right: 15px; }' });

test('a listing whose page was not read says that its common expenses are not known', async ({
  page,
}) => {
  await openApp(page, '/?sort=total_clp.desc');
  const row = sidePanel(page).locator('[data-row="MOCK000560"]');
  await expect(row).toContainText('$5.307.834 UF 128,00 \u00b7 fees unread');

  // The longest line of a listing that was not read. Next to a scrollbar it has 232 px.
  await withScrollbarRoom(page);
  const room = await row.evaluate((element) => {
    const line = element.querySelector('.font-bold') as HTMLElement;
    const { paddingRight } = getComputedStyle(line);
    return line.clientWidth - Number.parseFloat(paddingRight);
  });
  expect(room).toBe(232);
  const heights = await rows(page).evaluateAll((items) =>
    items.map((item) => Math.round(item.getBoundingClientRect().height)),
  );
  expect(new Set(heights)).toEqual(new Set([81]));

  await row.click();
  await expect(details(page)).toContainText(
    'Common expenses not read: the price is the rent alone.',
  );
  await expect(details(page)).toContainText('Published at UF 128,00');
  await expect(details(page)).not.toContainText('No common expenses added');
});

test('a project says so, and that its price is the lowest of its homes', async ({ page }) => {
  await openApp(page, '/?p=2');
  const row = sidePanel(page).locator('[data-row="MOCK000213"]');
  await expect(row).toContainText('from $1.676.000 $1.430.000 + $246.000');
  await expect(row.getByText('Project', { exact: true })).toBeVisible();
  // The longest lines of all are those of the projects, and they too fit next to a scrollbar.
  await withScrollbarRoom(page);
  expect(Math.round((await row.boundingBox())?.height ?? 0)).toBe(81);

  await row.click();
  await expect(details(page)).toContainText('from $1.676.000 per month');
  await expect(details(page).getByText('Project', { exact: true })).toBeVisible();
  await expect(details(page).locator('dl').first()).toContainText('Useful area');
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

  // The browser loads a row's picture when the row comes near the screen, and does not say
  // which page it is for. The address comes from the Api: in mock mode it holds a drawing, so
  // no server is asked for a picture, 320 px wide as the portal's small pictures are.
  const cover = rows(page).first().locator('img');
  await expect(cover).toBeVisible();
  await expect(cover).toHaveAttribute('src', /^data:image\/svg\+xml,/);
  await expect(cover).toHaveAttribute('loading', 'lazy');
  await expect(cover).toHaveAttribute('referrerpolicy', 'no-referrer');
  await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(320);

  // Each listing has a picture of its own (about five in a hundred have none).
  const addresses = await rows(page)
    .locator('img')
    .evaluateAll((covers) => covers.map((img) => img.getAttribute('src')));
  expect(addresses.length).toBeGreaterThan(80);
  expect(new Set(addresses).size).toBe(addresses.length);
});

test("a row's picture is its listing's cover, and a crossed-out one where there is none to show", async ({
  page,
}) => {
  await openApp(page, '/?p=3');
  const row = sidePanel(page).locator('[data-row="MOCK000061"]');
  expect(await pictureId(row.locator('img'))).toBe('000061-MLC00000000061_122026');
  const height = async () => (await row.boundingBox())?.height;
  expect(await height()).toBe(81);

  // A mock picture always loads: the browser's report of one that did not is made here.
  await row.locator('img').evaluate((img) => img.dispatchEvent(new Event('error')));
  await expect(row.locator('img')).toHaveCount(0);
  await expect(row.locator('svg.lucide-image-off')).toBeVisible();
  expect(await height()).toBe(81);

  // A listing without a cover asks for nothing.
  await page.goto('/?p=7');
  const withoutCover = sidePanel(page).locator('[data-row="MOCK000015"]');
  await expect(withoutCover.locator('svg.lucide-image-off')).toHaveCount(1);
  await expect(withoutCover.locator('img')).toHaveCount(0);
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
