import {
  chooseMode,
  collectErrors,
  count,
  expect,
  jumpTo,
  openApp,
  type Page,
  query,
  rowIds,
  rows,
  sidePanel,
  type TestWindow,
  test,
  whenIdle,
} from './helpers.ts';

// Mock mode: 1,180 active listings at 1,132 locations; 3 outliers, each alone at its location,
// are hidden until asked for. A price is the rent plus the common expenses, which nine listings
// in ten state.
const found = (shown: string) => `${shown} homes for rent of 1.180 active listings`;
const ALL = found('1.177');
const BUILDING: [number, number] = [-70.614559, -33.425876];
const BUILDING_KEY = '-33.425876,-70.614559'; // 18 listings, from $730.000 to $2.935.645
// A rectangle over the middle of the searched area; the building is outside it.
const ZONE = '-33.385,-70.6~-33.385,-70.55~-33.425,-70.55~-33.425,-70.6';
const ZONE_IN_URL = /^(-?\d+\.\d+,-?\d+\.\d+~){3}-?\d+\.\d+,-?\d+\.\d+$/;

/** The filters, in their column next to the map. */
const column = (page: Page) => page.getByRole('search', { name: 'Filters' });
const mapRegion = (page: Page) => page.getByRole('region', { name: 'Map of listings' });
/** A choice of a filter, by its name alone: after it the button says how many it leaves. */
const choice = (page: Page, name: string) =>
  column(page).getByRole('button', { name: new RegExp(`^${name} [\\d.]+ listings?$`) });
/** A range of the filters: its chart, its slider and its two fields. */
const range = (page: Page, name: string) => column(page).getByRole('group', { name, exact: true });
/** `Clear 2 filters`, over the filters; not there while none is set. */
const clear = (page: Page) => column(page).getByRole('button', { name: /^Clear \d+ filters?$/ });
/** How many locations the map holds. */
const features = (page: Page) =>
  page.evaluate(() => (window as unknown as TestWindow).__test.featureCount());

/** Where the middle of the map is. */
const center = (page: Page) =>
  page.evaluate(() => {
    const { lng, lat } = (window as unknown as TestWindow).__test.map.getCenter();
    return [lng, lat];
  });

/** A point of the map, as fractions of its width and height. */
async function mapPoint(page: Page, x: number, y: number) {
  const box = await mapRegion(page).boundingBox();
  if (!box) {
    throw new Error('The map has no box');
  }
  return { x: Math.round(box.x + box.width * x), y: Math.round(box.y + box.height * y) };
}

test('each filter narrows the list and the map, and "Clear" takes them all away', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page);
  await expect(count(page)).toHaveText(ALL);
  expect(await features(page)).toBe(1129);
  await expect(clear(page)).toHaveCount(0);

  // Bedrooms: any of the chosen counts.
  await choice(page, '2 bedrooms').click();
  await choice(page, '3 bedrooms').click();
  await expect(choice(page, '2 bedrooms')).toHaveAttribute('aria-pressed', 'true');
  await expect(count(page)).toHaveText(found('718'));
  await expect.poll(() => features(page)).toBe(691);

  // Price: a typed bound, then the slider with the keyboard (one step is $50.000). The track
  // starts at $500.000, and no listing with two or three bedrooms costs less than $650.000.
  const price = range(page, 'Price per month');
  await expect(price).toContainText('Any');
  await expect(price.getByLabel('To', { exact: true })).toHaveValue('');
  await price.getByLabel('To', { exact: true }).fill('2000000');
  await price.getByLabel('To', { exact: true }).press('Enter');
  await expect(count(page)).toHaveText(found('401'));
  await expect(price.getByLabel('To', { exact: true })).toHaveValue('2.000.000');
  const minimum = price.getByRole('slider', { name: 'Minimum: Price per month' });
  await minimum.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(minimum).toHaveAttribute('aria-valuetext', '$650.000');
  await expect(price.getByLabel('From', { exact: true })).toHaveValue('650.000');
  await expect(price).toContainText('$650.000 to $2.000.000');
  await expect(count(page)).toHaveText(found('401'));

  // Furnishing: one of two, or none.
  await choice(page, 'Furnished').click();
  await expect(count(page)).toHaveText(found('78'));

  // Days on market: a range like the price. Its note counts the listings without a known
  // date among those the other filters keep.
  const days = range(page, 'Days on market');
  await expect(days).toHaveAccessibleDescription('1 listing has no known date and never matches.');
  await days.getByLabel('To', { exact: true }).fill('90');
  await days.getByLabel('To', { exact: true }).press('Enter');
  await expect(count(page)).toHaveText(found('26'));
  await expect(days).toContainText('up to 90 days');
  await expect(clear(page)).toHaveText('Clear 4 filters');
  await expect
    .poll(() => query(page))
    .toEqual({ beds: '2,3', pmin: '650000', pmax: '2000000', furn: 'yes', dmax: '90' });

  // A choice lets go when it is pressed again. A range has a button that takes its bounds
  // away, and the keyboard goes on to its slider.
  await choice(page, 'Furnished').click();
  await expect(count(page)).toHaveText(found('100'));
  await column(page).getByRole('button', { name: 'Remove the filter: Days on market' }).click();
  await expect(count(page)).toHaveText(found('401'));
  await expect(days.getByRole('slider', { name: 'Minimum: Days on market' })).toBeFocused();

  await expect(clear(page)).toHaveText('Clear 2 filters');
  await clear(page).click();
  await expect(count(page)).toHaveText(ALL);
  await expect(clear(page)).toHaveCount(0);
  await expect(column(page).getByRole('searchbox')).toBeFocused();
  await expect.poll(() => query(page)).toEqual({});
  await expect.poll(() => features(page)).toBe(1129);
  expect(errors).toEqual([]);
});

test('a choice says how many listings it leaves, among those the other filters keep', async ({
  page,
}) => {
  await openApp(page);
  const button = (name: string) => column(page).getByRole('button', { name, exact: true });
  await expect(button('Apartments 1.061 listings')).toBeVisible();
  await expect(button('Houses 116 listings')).toBeVisible();
  await expect(button('New only 177 listings')).toBeVisible();

  // Its own filter changes nothing in it: the other choice still says what it would leave.
  await button('Houses 116 listings').click();
  await expect(button('Apartments 1.061 listings')).toBeVisible();
  // The others count the houses alone, and the number is what the click gives.
  await button('5+ bedrooms 9 listings').click();
  await expect(count(page)).toHaveText('9 houses for rent of 1.180 active listings');
  await expect(button('Houses 9 listings')).toHaveAttribute('aria-pressed', 'true');
});

test('the type of a listing is a filter: houses or apartments, and both without it', async ({
  page,
}) => {
  await openApp(page);
  const tagged = () => rows(page).filter({ has: page.getByText('House', { exact: true }) });
  // Both types are there: some rows of the first page are houses, and say so.
  expect(await tagged().count()).toBe(6);

  await choice(page, 'Houses').click();
  await expect(count(page)).toHaveText('116 houses for rent of 1.180 active listings');
  // Each house stands alone, so there are as many locations.
  await expect.poll(() => features(page)).toBe(116);
  await expect(tagged()).toHaveCount(100);
  await expect(choice(page, 'Houses')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => query(page)).toEqual({ type: 'house' });

  // One of the two at a time.
  await choice(page, 'Apartments').click();
  // The outliers hidden are three apartments: 1.061 and 116 are the 1.177 of both.
  await expect(count(page)).toHaveText('1.061 apartments for rent of 1.180 active listings');
  await expect(tagged()).toHaveCount(0);
  await expect(choice(page, 'Houses')).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => query(page)).toEqual({ type: 'apartment' });

  // Pressed again, it lets go.
  await choice(page, 'Apartments').click();
  await expect(count(page)).toHaveText(ALL);
  await expect(choice(page, 'Apartments')).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => query(page)).toEqual({});
});

test('the column of the filters folds, and gives its room to the map', async ({ page }) => {
  await openApp(page, '/?beds=2');
  const width = async () => (await mapRegion(page).boundingBox())?.width ?? 0;
  const before = await width();
  // The bars of the price per m² have the colours of the map: the map explains them only
  // when those are not on screen.
  const legend = mapRegion(page).getByText('Price per m²');
  await expect(legend).toHaveCount(0);

  await page.getByRole('button', { name: 'Hide filters' }).click();
  await expect(column(page)).toHaveCount(0);
  const button = page.getByRole('button', { name: 'Filters (1)' });
  await expect(button).toBeFocused();
  await expect(legend).toBeVisible();
  expect(await width()).toBe(before + 304);
  // The name and the two modes go to the bar.
  await expect(page.getByRole('heading', { name: 'Properties' })).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Rent or sale' })).toBeVisible();

  await button.click();
  await expect(column(page)).toBeVisible();
  await expect(choice(page, '2 bedrooms')).toHaveAttribute('aria-pressed', 'true');
  expect(await width()).toBe(before);
});

test('without room for the column the filters open over the page', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await openApp(page);
  await expect(column(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Filters' });
  await expect(sheet.getByRole('button', { name: 'Show 1.177 listings' })).toBeVisible();

  // They act at once, on results that stay in sight.
  await sheet.getByRole('button', { name: /^2 bedrooms / }).click();
  await expect(count(page)).not.toHaveText(ALL);
  await expect.poll(() => query(page)).toEqual({ beds: '2' });
  await sheet.getByRole('button', { name: /^Show \S+ listings/ }).click();
  await expect(sheet).toBeHidden();
  const button = page.getByRole('button', { name: 'Filters (1)' });
  await expect(button).toBeFocused();

  // The table needs the width, also in a window where the map leaves room for the column.
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(column(page)).toBeVisible();
  await page.getByRole('radio', { name: 'Table' }).click();
  await expect(column(page)).toHaveCount(0);
  await expect(button).toBeVisible();
});

test('a window with no more room for the column hands the keyboard to the button of the filters', async ({
  page,
}) => {
  await openApp(page);
  await column(page).getByRole('searchbox').focus();
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(column(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Filters', exact: true })).toBeFocused();
});

test.describe('on a touch screen wider than a phone', () => {
  test.use({ viewport: { width: 1024, height: 700 }, hasTouch: true, isMobile: true });

  test('a finger that goes up over a slider scrolls the filters, and sets none', async ({
    page,
  }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Filters', exact: true }).tap();
    const sheet = page.getByRole('dialog', { name: 'Filters' });
    const thumb = sheet.getByRole('slider', { name: 'Minimum: Area' });
    // Once the sheet has slid in.
    await expect.poll(async () => (await thumb.boundingBox())?.x ?? -1).toBeGreaterThan(0);
    const scroller = thumb.locator('xpath=ancestor::*[contains(@class, "overflow-y-auto")][1]');
    const scrolled = () => scroller.evaluate((box) => box.scrollTop);
    const client = await page.context().newCDPSession(page);
    const swipe = async (x: number, y: number, right: number, up: number) => {
      const at = (step: number) => [{ x: x + (right * step) / 8, y: y - (up * step) / 8 }];
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
      for (let step = 1; step <= 8; step++) {
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(step) });
      }
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };

    // From the line between the thumbs, where a mouse would bring the nearest one.
    const line = await thumb.boundingBox();
    if (!line) {
      throw new Error('The slider has no box');
    }
    const middle = { x: line.x + line.width / 2, y: line.y + line.height / 2 };
    await swipe(middle.x + 80, middle.y, 0, 100);
    await expect.poll(scrolled).toBeGreaterThan(0);
    await whenIdle(page);
    expect(query(page)).toEqual({});

    // A thumb taken sideways does move.
    await expect
      .poll(async () => {
        const first = await scrolled();
        await page.waitForTimeout(100);
        return (await scrolled()) === first;
      })
      .toBe(true);
    const now = await thumb.boundingBox();
    if (!now) {
      throw new Error('The thumb has no box');
    }
    await swipe(now.x + now.width / 2, now.y + now.height / 2, 60, 0);
    await expect.poll(() => Number(query(page).amin ?? 0)).toBeGreaterThan(0);
  });
});

test('a copied address opens the same view in another tab', async ({ page, context }) => {
  await openApp(page);
  await column(page).getByRole('searchbox').fill('las condes');
  await choice(page, '2 bedrooms').click();
  await choice(page, 'Unfurnished').click();
  await sidePanel(page).getByRole('combobox', { name: 'Order' }).click();
  await page.getByRole('option', { name: 'Price: low to high' }).click();
  await expect
    .poll(() => query(page))
    .toEqual({ q: 'las condes', beds: '2', furn: 'no', sort: 'total_clp.asc' });
  await whenIdle(page);
  // An open list hides the rest of the page from roles until it is gone.
  await expect(page.getByRole('listbox')).toHaveCount(0);

  const view = async (tab: Page) => ({
    count: await count(tab).textContent(),
    ids: await rowIds(tab),
    features: await features(tab),
    pressed: await column(tab).locator('[aria-pressed="true"]').allTextContents(),
  });
  const original = await view(page);
  expect(original.ids.length).toBeGreaterThan(0);
  expect(original.pressed).toHaveLength(2);

  // The mock session belongs to one tab, so the new one signs in first.
  const tab = await context.newPage();
  await openApp(tab, page.url());
  expect(await view(tab)).toEqual(original);
  await expect(column(tab).getByRole('searchbox')).toHaveValue('las condes');
  await expect(choice(tab, '2 bedrooms')).toHaveAttribute('aria-pressed', 'true');
  await expect(choice(tab, 'Unfurnished')).toHaveAttribute('aria-pressed', 'true');
  await expect(sidePanel(tab).getByRole('combobox', { name: 'Order' })).toHaveText(
    'Price: low to high',
  );
});

test('the order of the results is kept in the address and starts at the first page', async ({
  page,
}) => {
  await openApp(page, '/?p=2');
  const order = sidePanel(page).getByRole('combobox', { name: 'Order' });
  await expect(order).toHaveText('Newest first');

  await order.click();
  await page.getByRole('option', { name: 'Price: low to high' }).click();
  await expect.poll(() => query(page)).toEqual({ sort: 'total_clp.asc' });
  await expect(page.getByRole('navigation', { name: 'Pages' })).toContainText('Page 1 of 12');
  // The first figure of a row is its price: the rent plus the common expenses.
  const prices = await rows(page).evaluateAll((items) =>
    items.map((item) =>
      Number(/\$([\d.]+)/.exec(item.textContent ?? '')?.[1]?.replaceAll('.', '')),
    ),
  );
  expect(prices).toHaveLength(100);
  expect(prices).toEqual([...prices].sort((a, b) => a - b));

  const ids = await rowIds(page);
  await page.reload();
  await whenIdle(page);
  await expect(order).toHaveText('Price: low to high');
  expect(await rowIds(page)).toEqual(ids);
});

test('the order by price goes by the rent plus the common expenses', async ({ page }) => {
  await openApp(page, '/?sort=total_clp.asc');
  const panel = sidePanel(page);
  await expect(panel.getByRole('combobox', { name: 'Order' })).toHaveText('Price: low to high');

  // The three cheapest ask the same rent, UF 8,00: their common expenses put them in order.
  // By the rent alone they would go by their ids, MOCK000263 first.
  const ids = await rowIds(page);
  expect(ids.slice(0, 3)).toEqual(['MOCK000373', 'MOCK000590', 'MOCK000263']);
  await expect(rows(page).nth(0)).toContainText('$358.740 UF 8,00 + $27.000');
  await expect(rows(page).nth(1)).toContainText('$366.740 UF 8,00 + $35.000');
  await expect(rows(page).nth(2)).toContainText('$392.740 UF 8,00 + $61.000');

  // A rent of $480.000 without common expenses comes before one of $410.000 with $75.000.
  expect(ids.slice(6, 8)).toEqual(['MOCK000152', 'MOCK000111']);
  await expect(rows(page).nth(6)).toContainText('$480.000 rent only');
  await expect(rows(page).nth(7)).toContainText('$485.000 $410.000 + $75.000');

  // The other way round the dearest comes first: a large house, and after it a rent of
  // $3.770.000 plus $550.000.
  await panel.getByRole('combobox', { name: 'Order' }).click();
  await page.getByRole('option', { name: 'Price: high to low' }).click();
  await expect.poll(() => query(page)).toEqual({ sort: 'total_clp.desc' });
  await expect(rows(page).first()).toContainText('$5.307.834 UF 128,00');
  await expect(rows(page).nth(1)).toContainText('$4.320.000 $3.770.000 + $550.000');
  expect((await rowIds(page)).slice(0, 3)).toEqual(['MOCK000560', 'MOCK000882', 'MOCK001119']);

  // The price per m² is on that price as well: the lowest is a listing without common expenses.
  await panel.getByRole('combobox', { name: 'Order' }).click();
  await page.getByRole('option', { name: 'Price per m²: low to high' }).click();
  await expect.poll(() => query(page)).toEqual({ sort: 'total_clp_per_m2.asc' });
  await expect(rows(page).first()).toContainText('$880.000 rent only');
  await expect(rows(page).first()).toContainText('$13.750/m²');
  const perM2 = await rows(page).evaluateAll((items) =>
    items.map((item) =>
      Number(/\$([\d.]+)\/m²/.exec(item.textContent ?? '')?.[1]?.replaceAll('.', '')),
    ),
  );
  expect(perM2).toHaveLength(100);
  expect(perM2).toEqual([...perM2].sort((a, b) => a - b));
});

test('an address from before the common expenses, ordered by the rent, opens newest first', async ({
  page,
}) => {
  // The orders by price were called `price_clp` then; the address has no such order now.
  await openApp(page, '/?sort=price_clp.asc');
  await expect(sidePanel(page).getByRole('combobox', { name: 'Order' })).toHaveText('Newest first');
  await expect(count(page)).toHaveText(ALL);
  expect((await rowIds(page))[0]).toBe('MOCK000118');
  await expect(rows(page).first()).toContainText('Today');
});

test('the price and the price per m² are filtered on the rent plus the common expenses', async ({
  page,
}) => {
  // MOCK000061: a rent of $940.000 and common expenses of $173.000 make $1.113.000, on 46 m².
  // Its rent is under this limit; its price is over it.
  await openApp(page, '/?q=mock000061&pmax=1000000');
  await expect(count(page)).toHaveText(found('0'));
  await expect(range(page, 'Price per month')).toContainText('up to $1.000.000');

  // Both ends count: from the limit its rent passes, up to its price to the peso.
  await page.goto('/?q=mock000061&pmin=1000000&pmax=1113000');
  await whenIdle(page);
  await expect(count(page)).toHaveText('1 home for rent of 1.180 active listings');
  await expect(rows(page)).toContainText('$1.113.000 $940.000 + $173.000');
  await page.goto('/?q=mock000061&pmax=1112999');
  await whenIdle(page);
  await expect(count(page)).toHaveText(found('0'));

  // The price per m² the same: $20.435/m² on the rent, $24.196/m² on the price.
  await page.goto('/?q=mock000061&ppmax=24000');
  await whenIdle(page);
  await expect(count(page)).toHaveText(found('0'));
  await page.goto('/?q=mock000061&ppmin=24000');
  await whenIdle(page);
  await expect(count(page)).toHaveText('1 home for rent of 1.180 active listings');
  await expect(rows(page)).toContainText('$24.196/m²');

  // Each of the two ranges says what it reads: written under its fields, and said with its name.
  const priceNote = 'In pesos: rent plus common expenses, when the listing states them.';
  const price = range(page, 'Price per month');
  await expect(price.getByText(priceNote)).toBeVisible();
  await expect(price).toHaveAccessibleDescription(priceNote);
  const perM2 = range(page, 'Price per m²');
  await expect(perM2).toContainText('from $24.000');
  const perM2Note = 'In pesos, on the rent plus common expenses.';
  await expect(perM2.getByText(perM2Note)).toBeVisible();
  await expect(perM2).toHaveAccessibleDescription(perM2Note);
});

test('the search finds listings by words of the title or by id, and an empty result offers a way out', async ({
  page,
}) => {
  await openApp(page);
  const search = column(page).getByRole('searchbox');

  // Every word, in any order. The address is written once the typing pauses.
  await search.fill('vitacura 3 bedroom');
  await expect(count(page)).toHaveText(found('80'));
  await expect(page).toHaveURL(/\?q=vitacura\+3\+bedroom$/);

  await search.fill('mock000061');
  await expect(count(page)).toHaveText('1 home for rent of 1.180 active listings');
  await expect(rows(page)).toHaveCount(1);
  await expect.poll(() => features(page)).toBe(1);

  await search.fill('zzzz');
  await expect(count(page)).toHaveText(found('0'));
  await expect(sidePanel(page)).toContainText('No listing matches these filters.');
  await expect(rows(page)).toHaveCount(0);
  await expect.poll(() => features(page)).toBe(0);

  await sidePanel(page).getByRole('button', { name: 'Clear filters' }).click();
  await expect(count(page)).toHaveText(ALL);
  await expect(search).toHaveValue('');
  await expect(rows(page).first()).toBeFocused();
});

test('the price can be set in the other money of the mode, at the UF of today', async ({
  page,
}) => {
  const errors = collectErrors(page);
  // The mock's UF is $41.467,45: UF 48 is $1.990.437,6, and every total is in whole pesos.
  await openApp(page, '/?pmax=1990437');
  const inPesos = await count(page).textContent();
  await page.goto('/?pmax=2000000');
  await whenIdle(page);
  const price = range(page, 'Price per month');
  const money = (name: string) => price.getByRole('radio', { name, exact: true });
  const to = price.getByLabel('To', { exact: true });
  await expect(money('CLP')).toBeChecked();
  await expect(count(page)).not.toHaveText(inPesos ?? '');

  // A rent in UF: the bound is taken along, rounded to whole UF, and read back at the UF.
  await money('UF').click();
  await expect.poll(() => query(page)).toEqual({ pmax: '48', cur: 'uf' });
  await expect(money('UF')).toBeChecked();
  await expect(to).toHaveValue('48');
  await expect(price).toContainText('up to UF 48');
  await expect(price).toHaveAccessibleDescription(
    'In UF at the value of today: rent plus common expenses, when the listing states them.',
  );
  await expect(count(page)).toHaveText(inPesos ?? '');
  await to.fill('40');
  await to.press('Enter');
  await expect.poll(() => query(page)).toEqual({ pmax: '40', cur: 'uf' });
  await expect(count(page)).not.toHaveText(inPesos ?? '');

  // Back in pesos, to ten thousand: $1.658.698 is $1.660.000.
  await money('CLP').click();
  await expect.poll(() => query(page)).toEqual({ pmax: '1660000' });
  await expect(to).toHaveValue('1.660.000');

  // The money stays when the filters are cleared, and goes with the mode.
  await money('UF').click();
  await expect.poll(() => query(page).cur).toBe('uf');
  await expect(clear(page)).toHaveText('Clear 1 filter');
  await clear(page).click();
  await expect.poll(() => query(page)).toEqual({ cur: 'uf' });
  await expect(money('UF')).toBeChecked();
  await chooseMode(page, 'Sale');
  await expect.poll(() => query(page)).toEqual({ op: 'sale' });

  // A sale in pesos, at the UF of today.
  const salePrice = range(page, 'Price');
  await salePrice.getByLabel('From', { exact: true }).fill('4000');
  await salePrice.getByLabel('From', { exact: true }).press('Enter');
  await salePrice.getByRole('radio', { name: 'CLP', exact: true }).click();
  await expect.poll(() => query(page)).toEqual({ op: 'sale', pmin: '165870000', cur: 'clp' });
  await expect(salePrice).toContainText('from $165.870.000');
  await expect(salePrice).toHaveAccessibleDescription('In pesos at the UF of today.');
  expect(errors).toEqual([]);
});

test('typed bounds are put in order, and the cross takes them away', async ({ page }) => {
  await openApp(page);
  const area = range(page, 'Area');
  const remove = area.getByRole('button', { name: 'Remove the filter: Area' });
  await expect(remove).toHaveCount(0);

  await area.getByLabel('From', { exact: true }).fill('120');
  await area.getByLabel('To', { exact: true }).fill('60');
  await area.getByLabel('To', { exact: true }).press('Enter');
  await expect.poll(() => query(page)).toEqual({ amin: '60', amax: '120' });
  await expect(area.getByLabel('From', { exact: true })).toHaveValue('60');
  await expect(area).toContainText('60 m² to 120 m²');
  await expect(count(page)).not.toHaveText(ALL);

  await remove.click();
  await expect.poll(() => query(page)).toEqual({});
  await expect(count(page)).toHaveText(ALL);
  await expect(area).toContainText('Any');

  // A thumb moved with the keyboard goes back to its end when the bounds are taken away.
  const smallest = area.getByRole('slider', { name: 'Minimum: Area' });
  await smallest.focus();
  await page.keyboard.press('ArrowRight');
  await expect(smallest).not.toHaveAttribute('aria-valuetext', 'No minimum');
  await expect.poll(() => Object.keys(query(page))).toEqual(['amin']);
  await remove.click();
  await expect(smallest).toHaveAttribute('aria-valuetext', 'No minimum');
  await expect.poll(() => query(page)).toEqual({});
});

test('the days on market are a range: its fields, its slider and the address', async ({ page }) => {
  // The longest of this file: close to the 30 s a test has, on a computer that is busy.
  test.slow();
  const errors = collectErrors(page);
  await openApp(page);
  const days = range(page, 'Days on market');
  const from = days.getByLabel('From', { exact: true });
  const to = days.getByLabel('To', { exact: true });
  const lower = days.getByRole('slider', { name: 'Minimum: Days on market' });
  const upper = days.getByRole('slider', { name: 'Maximum: Days on market' });

  // The note about the listings without a known date: written under the fields, and said with
  // the name of the range.
  const note = '30 listings have no known date and never match.';
  await expect(days.getByText(note)).toBeVisible();
  await expect(days).toHaveAccessibleDescription(note);
  await expect(lower).toHaveAttribute('aria-valuetext', 'No minimum');
  await expect(upper).toHaveAttribute('aria-valuetext', 'No limit');

  // By its fields. Any bound leaves those 30 out, even "from zero days".
  await from.fill('0');
  await from.press('Enter');
  await expect(count(page)).toHaveText(found('1.147'));
  await expect(days).toContainText('from 0 days');
  await from.fill('3');
  await to.fill('30');
  await to.press('Enter');
  await expect(count(page)).toHaveText(found('89'));
  await expect(days).toContainText('3 days to 30 days');
  await expect.poll(() => query(page)).toEqual({ dmin: '3', dmax: '30' });

  // By its slider, with the keyboard: a step is one day, and one day is said in the singular.
  await lower.focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(lower).toHaveAttribute('aria-valuetext', '1 day');
  await expect(from).toHaveValue('1');
  await expect(count(page)).toHaveText(found('173'));
  await expect(days).toContainText('1 day to 30 days');

  // A short range paints the bar its listings are in.
  await expect(days.locator('[data-bar="in"]')).toHaveCount(11);

  // And with the mouse: the upper thumb, taken to the end of the track, is no limit.
  const track = await days.locator('[data-slot="slider"]').boundingBox();
  const thumb = await upper.boundingBox();
  if (!track || !thumb) {
    throw new Error('The slider has no box');
  }
  const height = thumb.y + thumb.height / 2;
  await page.mouse.move(thumb.x + thumb.width / 2, height);
  await page.mouse.down();
  await page.mouse.move(track.x + track.width + 20, height, { steps: 5 });
  await page.mouse.up();
  await expect(upper).toHaveAttribute('aria-valuetext', 'No limit');
  await expect(lower).toHaveAttribute('aria-valuetext', '1 day');
  await expect(to).toHaveValue('');
  await expect(count(page)).toHaveText(found('1.107'));
  await expect(days).toContainText('from 1 day');
  await expect.poll(() => query(page)).toEqual({ dmin: '1' });

  // The address alone brings the same view back.
  await page.reload();
  await whenIdle(page);
  await expect(count(page)).toHaveText(found('1.107'));
  await expect(days).toContainText('from 1 day');
  await expect(from).toHaveValue('1');
  await expect(to).toHaveValue('');
  await expect(lower).toHaveAttribute('aria-valuetext', '1 day');

  // The cross takes both bounds away.
  const remove = days.getByRole('button', { name: 'Remove the filter: Days on market' });
  await remove.click();
  await expect.poll(() => query(page)).toEqual({});
  await expect(count(page)).toHaveText(ALL);
  await to.fill('7');
  await to.press('Enter');
  await expect(count(page)).toHaveText(found('183'));
  await expect(days).toContainText('up to 7 days');
  await expect.poll(() => query(page)).toEqual({ dmax: '7' });

  // The track ends at 90 days, so the mouse reaches every day: pixel by pixel, there and
  // back, the upper thumb stops on each of the days from 8 to 30. (Its first move is a jump
  // of a day or two: Radix reads the pointer on the whole width of the slider and draws
  // the thumb a little inside it.)
  const seen = new Set<string>();
  const start = await upper.boundingBox();
  if (!start) {
    throw new Error('The thumb has no box');
  }
  const midX = start.x + start.width / 2;
  const midY = start.y + start.height / 2;
  await page.mouse.move(midX, midY);
  await page.mouse.down();
  for (const moved of [...Array(90).keys(), ...[...Array(96).keys()].map((back) => 89 - back)]) {
    await page.mouse.move(midX + moved, midY);
    seen.add((await upper.getAttribute('aria-valuenow')) ?? '');
  }
  await page.mouse.move(midX + 60, midY);
  await page.mouse.up();
  for (let day = 8; day <= 30; day += 1) {
    expect([...seen]).toContain(String(day));
  }
  await expect.poll(() => Object.keys(query(page))).toEqual(['dmax']);
  await to.fill('7');
  await to.press('Enter');
  await expect.poll(() => query(page)).toEqual({ dmax: '7' });

  // The two thumbs are a few pixels apart and the lower one is at its end, where it could
  // only go over the upper one: a press on it that goes right raises the limit instead.
  await to.fill('1');
  await to.press('Enter');
  await expect.poll(() => query(page)).toEqual({ dmax: '1' });
  const knob = await lower.boundingBox();
  if (!knob) {
    throw new Error('The thumb has no box');
  }
  await page.mouse.move(knob.x + knob.width / 2, knob.y + knob.height / 2);
  await page.mouse.down();
  await page.mouse.move(knob.x + knob.width / 2 + 40, knob.y + knob.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => Number(query(page).dmax)).toBeGreaterThan(1);
  expect(Object.keys(query(page))).toEqual(['dmax']);
  await to.fill('7');
  await to.press('Enter');
  await expect.poll(() => query(page)).toEqual({ dmax: '7' });
  await remove.click();
  await expect(count(page)).toHaveText(ALL);
  await expect.poll(() => query(page)).toEqual({});
  expect(errors).toEqual([]);
});

test('New keeps the listings with that tag, and no other', async ({ page }) => {
  await openApp(page);
  const fresh = choice(page, 'New only');
  const tagged = rows(page).filter({ has: page.getByText('New', { exact: true }) });
  await expect(fresh).toHaveAttribute('aria-pressed', 'false');
  // What it means, for the mouse that rests on it and for a screen reader.
  await expect(fresh).toHaveAccessibleDescription('Listed in the last 3 days');

  await fresh.click();
  await expect(fresh).toHaveAttribute('aria-pressed', 'true');
  await expect(count(page)).toHaveText(found('177'));
  await expect.poll(() => query(page)).toEqual({ fresh: 'true' });
  await expect(tagged).toHaveCount(await rows(page).count());

  // It holds next to another filter, and after a reload.
  await choice(page, '2 bedrooms').click();
  await expect.poll(() => query(page)).toEqual({ fresh: 'true', beds: '2' });
  await page.reload();
  await whenIdle(page);
  await expect(fresh).toHaveAttribute('aria-pressed', 'true');
  await expect(tagged).toHaveCount(await rows(page).count());

  // The same button takes it away.
  await fresh.click();
  await expect(fresh).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => query(page)).toEqual({ beds: '2' });

  // None of those it leaves out has the tag: the newest of them is five days old.
  await page.goto('/?dmin=4');
  await whenIdle(page);
  await expect(rows(page).first()).toContainText('5 days ago');
  await expect(tagged).toHaveCount(0);
});

test('every control of the filters has the same weight of letter, set or not, and every name another', async ({
  page,
}) => {
  // Those that scroll: the mode over them is no filter.
  const weights = (selector: string) =>
    column(page)
      .locator('.overflow-y-auto')
      .locator(selector)
      .filter({ hasText: /./ })
      .evaluateAll((texts) => [...new Set(texts.map((text) => getComputedStyle(text).fontWeight))]);
  // What can be pressed, and the names of the filters (a range's too), which are for the eye.
  const controls = 'button, [role="combobox"]';
  const names = 'p[aria-hidden="true"]';
  await openApp(page);
  expect(await weights(controls)).toEqual(['400']);
  expect(await weights(names)).toEqual(['600']);
  await page.goto('/?type=house&pmax=3000000&beds=2&baths=2&furn=yes&dmax=30&fresh=true&mine=all');
  await whenIdle(page);
  await expect(clear(page)).toHaveText('Clear 8 filters');
  expect(await weights(controls)).toEqual(['400']);
  expect(await weights(names)).toEqual(['600']);
  await expect(clear(page)).toHaveCSS('font-weight', '400');
});

test('an address from before the range, with `age`, opens without that filter', async ({
  page,
}) => {
  await openApp(page, '/?age=30');
  await expect(count(page)).toHaveText(ALL);
  await expect(clear(page)).toHaveCount(0);

  // Next to a filter of today it is still left alone.
  await page.goto('/?age=30&dmax=7');
  await whenIdle(page);
  await expect(count(page)).toHaveText(found('183'));
  await expect(clear(page)).toHaveText('Clear 1 filter');
});

test('outliers stay out of the results until they are asked for', async ({ page }) => {
  await openApp(page);
  const panel = sidePanel(page);
  await expect(panel).toContainText('3 outliers hidden');

  await panel.getByRole('button', { name: 'Show outliers' }).click();
  await expect(count(page)).toHaveText('1.180 homes for rent');
  await expect(panel).toContainText('3 outliers shown');
  await expect(clear(page)).toHaveText('Clear 1 filter');
  await expect.poll(() => query(page)).toEqual({ outl: 'true' });
  await expect.poll(() => features(page)).toBe(1132);

  await panel.getByRole('button', { name: 'Hide outliers' }).click();
  await expect(count(page)).toHaveText(ALL);
  await expect.poll(() => query(page)).toEqual({});
});

test('what was set from the list or the map can be taken away among the filters too', async ({
  page,
}) => {
  // No house is an outlier, so the list has no line about them, and the table has no zone.
  await page.setViewportSize({ width: 1680, height: 900 });
  await openApp(page, `/?v=table&type=house&outl=true&zone=${ZONE}`);
  await expect(clear(page)).toHaveText('Clear 3 filters');
  const search = column(page).getByRole('searchbox');

  await column(page).getByRole('button', { name: 'Clear zone' }).click();
  await expect(search).toBeFocused();
  await expect.poll(() => query(page)).toEqual({ v: 'table', type: 'house', outl: 'true' });
  await search.blur();
  const outliers = column(page).getByRole('button', { name: 'Show outliers' });
  await expect(outliers).toHaveAttribute('aria-pressed', 'true');
  await outliers.click();
  await expect(search).toBeFocused();
  await expect.poll(() => query(page)).toEqual({ v: 'table', type: 'house' });
  await expect(outliers).toHaveCount(0);
  await expect(column(page).getByRole('button', { name: 'Clear zone' })).toHaveCount(0);
});

test('an outlier opened from a link says why it is not among the results', async ({ page }) => {
  await openApp(page, '/?id=MOCK000101');

  const panel = sidePanel(page);
  await expect(panel.getByRole('status')).toHaveText(
    'This listing does not match the current filters.',
  );
  await expect(panel).toContainText('Hidden from the results by default: more than 10 bedrooms.');
});

test('an open listing that stops matching stays open, and closing it keeps the filters', async ({
  page,
}) => {
  await openApp(page);
  const panel = sidePanel(page);
  const [first] = await rowIds(page);
  await rows(page).first().click();
  await expect(panel).toContainText('1 of 1.177');

  await column(page).getByRole('searchbox').fill('zzzz');
  await expect(panel.getByRole('status')).toHaveText(
    'This listing does not match the current filters.',
  );
  await expect(page).toHaveURL(new RegExp(`\\?id=${first}&q=zzzz$`));

  // Closing does not go back to the address from before the filter. With no row to return to,
  // the keyboard is on the count.
  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(count(page)).toHaveText(found('0'));
  await expect(page).toHaveURL(/\?q=zzzz$/);
  await expect(count(page)).toBeFocused();
});

test('text typed just before a listing is opened is still there after it is closed', async ({
  page,
}) => {
  await openApp(page);
  const search = column(page).getByRole('searchbox');
  const close = sidePanel(page).getByRole('button', { name: 'Close' });

  // The address gets the text after a pause in the typing; the listing is opened before that.
  await search.fill('las condes');
  await rows(page).first().click();
  await close.click();
  await expect(close).toBeHidden();
  await expect(search).toHaveValue('las condes');
  await expect(page).toHaveURL(/\?q=las\+condes$/);
  await expect(count(page)).not.toHaveText(ALL);
});

test('filters changed under an open listing: the list is at its top when it shows again', async ({
  page,
}) => {
  await openApp(page);
  const list = sidePanel(page).locator('[data-rows]');

  await rows(page).first().focus();
  await page.keyboard.press('End');
  expect(await list.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);

  // Open the last row, then leave it out of the results with another number of bedrooms.
  const beds = /(\d+) bd/.exec((await rows(page).last().textContent()) ?? '')?.[1];
  await page.keyboard.press('Enter');
  await choice(page, beds === '1' ? '2 bedrooms' : '1 bedroom').click();
  await expect(sidePanel(page).getByRole('status')).toHaveText(
    'This listing does not match the current filters.',
  );

  await page.keyboard.press('Escape');
  await expect(rows(page).first()).toBeFocused();
  expect(await list.evaluate((element) => element.scrollTop)).toBe(0);
});

test('a filter that brings the open listing back does not move the map', async ({ page }) => {
  await openApp(page, '/?id=MOCK000061');
  // Somewhere else: the marker of the open listing is out of view.
  await jumpTo(page, BUILDING, 16);
  const before = await center(page);
  const search = column(page).getByRole('searchbox');
  const notice = sidePanel(page).getByRole('status');

  await search.fill('zzzz');
  await expect(notice).toBeVisible();
  await search.fill('');
  await expect(notice).toHaveCount(0);
  await whenIdle(page);
  expect(await center(page)).toEqual(before);
});

test('a building lists only its listings that match, and says how many do not', async ({
  page,
}) => {
  await openApp(page, `/?loc=${BUILDING_KEY}&pmax=1000000`);
  const panel = sidePanel(page);

  // Three of the 18 ask a rent of up to $1.000.000. One of them, MOCK000014, asks $940.000
  // plus $177.000 of common expenses: its price is over the limit, and two are left.
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText('2 listings at this location');
  expect(await rowIds(page)).toEqual(['MOCK000007', 'MOCK000010']);
  await expect(rows(page).nth(0)).toContainText('$730.000 rent only');
  await expect(rows(page).nth(1)).toContainText('$877.414 UF 18,00 + $131.000');
  await expect(panel).toContainText('16 more at this location do not match the current filters.');

  // None of them is inside this zone.
  await page.goto(`/?loc=${BUILDING_KEY}&zone=${ZONE}`);
  await whenIdle(page);
  await expect(panel).toContainText(
    'The 18 listings at this location do not match the current filters.',
  );
  await expect(rows(page)).toHaveCount(0);
});

test('a zone in the address filters the listings and is outlined on the map', async ({ page }) => {
  await openApp(page, `/?zone=${ZONE}`);

  await expect(count(page)).toHaveText(found('436'));
  await expect(clear(page)).toHaveText('Clear 1 filter');
  const outline = await page.evaluate(
    () =>
      (window as unknown as TestWindow).__test.map.queryRenderedFeatures({
        layers: ['zone-line'],
      }).length,
  );
  expect(outline).toBeGreaterThan(0);

  const map = mapRegion(page);
  await expect(map.getByRole('button', { name: 'Redraw zone' })).toBeVisible();
  await map.getByRole('button', { name: 'Clear zone' }).click();
  await expect(count(page)).toHaveText(ALL);
  await expect.poll(() => query(page)).toEqual({});
  await expect(map.getByRole('button', { name: 'Draw zone' })).toBeFocused();
});

test('a zone is drawn with clicks on the map and closed on its first corner', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  const map = mapRegion(page);

  await map.getByRole('button', { name: 'Draw zone' }).click();
  const strip = map.getByRole('group', { name: 'Drawing a zone' });
  await expect(strip).toBeFocused();
  await expect(strip.getByRole('button', { name: 'Finish' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );

  // Four corners, away from the buttons over the map. Markers under a click are not opened.
  const corners = [
    await mapPoint(page, 0.25, 0.5),
    await mapPoint(page, 0.75, 0.5),
    await mapPoint(page, 0.75, 0.8),
    await mapPoint(page, 0.25, 0.8),
  ];
  for (const corner of corners) {
    await page.mouse.click(corner.x, corner.y);
  }
  await expect(strip).toContainText('4 corners');
  await expect(strip.getByRole('button', { name: 'Finish' })).not.toHaveAttribute(
    'aria-disabled',
    'true',
  );
  expect(query(page)).toEqual({});

  const [first] = corners;
  await page.mouse.click(first?.x ?? 0, first?.y ?? 0);
  await expect(strip).toBeHidden();
  await expect.poll(() => Object.keys(query(page))).toEqual(['zone']);
  expect(query(page).zone).toMatch(ZONE_IN_URL);
  await expect(count(page)).toHaveText(/^\d+ homes for rent of 1\.180 active listings$/);
  await expect(count(page)).not.toHaveText(ALL);
  await expect(clear(page)).toHaveText('Clear 1 filter');
  await whenIdle(page);
  const inside = await features(page);
  expect(inside).toBeGreaterThan(0);
  expect(inside).toBeLessThan(1129);
  expect(errors).toEqual([]);
});

test('Esc leaves the drawing, and the visible map can be taken as the zone', async ({ page }) => {
  await openApp(page, '/?id=MOCK000061');
  const map = mapRegion(page);
  const draw = map.getByRole('button', { name: 'Draw zone' });
  const strip = map.getByRole('group', { name: 'Drawing a zone' });

  await draw.click();
  for (const corner of [await mapPoint(page, 0.25, 0.5), await mapPoint(page, 0.75, 0.8)]) {
    await page.mouse.click(corner.x, corner.y);
  }
  await expect(strip).toContainText('2 corners');

  // Esc closes an open list of choices first, and the drawing goes on.
  await column(page).getByRole('combobox', { name: 'My marks' }).click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(strip).toContainText('2 corners');

  // So it does in a field of a range: what was typed is left out, the field keeps the focus,
  // and the drawing and the open listing stay.
  const area = range(page, 'Area');
  const from = area.getByLabel('From', { exact: true });
  await from.fill('80');
  await page.keyboard.press('Escape');
  await expect(from).toHaveValue('');
  await expect(from).toBeFocused();
  await expect(area).toContainText('Any');
  await expect(strip).toContainText('2 corners');
  await whenIdle(page);
  expect(query(page)).toEqual({ id: 'MOCK000061' });

  // Esc then ends the drawing only: the listing stays open, and there is no zone.
  await page.keyboard.press('Escape');
  await expect(strip).toBeHidden();
  await expect(draw).toBeFocused();
  await expect(page).toHaveURL(/\?id=MOCK000061$/);

  // With the keyboard alone: the zone is what the map shows.
  await jumpTo(page, [-70.565, -33.411], 14);
  await page.keyboard.press('Enter');
  await expect(strip).toBeFocused();
  await strip.getByRole('button', { name: 'Use the visible map' }).press('Enter');
  await expect(strip).toBeHidden();
  await expect.poll(() => query(page).zone ?? '').toMatch(ZONE_IN_URL);
  await expect(map.getByRole('button', { name: 'Redraw zone' })).toBeFocused();
  await expect(map.getByRole('button', { name: 'Clear zone' })).toBeVisible();
});
