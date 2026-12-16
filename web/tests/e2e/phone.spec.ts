// The phone layout (below 768 px): the map or the list, one at a time; a card for the marker
// that was tapped; a listing, a building and the filters over the whole screen. Only the `phone`
// project runs this file, and of the other specs only `smoke` (see playwright.config.ts).
import {
  collectErrors,
  expect,
  highlighted,
  jumpTo,
  markerPoint,
  mode,
  openApp,
  type Page,
  pictureId,
  query,
  rowIds,
  rows,
  sidePanel,
  type TestWindow,
  test,
  whenIdle,
} from './helpers.ts';

const ALL = '1.177 homes for rent of 1.180 active listings';
const SINGLE: [number, number] = [-70.564239, -33.404826];
const SINGLE_KEY = '-33.404826,-70.564239'; // MOCK000061
const BUILDING: [number, number] = [-70.614559, -33.425876];
const BUILDING_KEY = '-33.425876,-70.614559'; // 18 listings
/** North of every listing: a tap there is on no marker. */
const NOWHERE: [number, number] = [-70.55, -33.2];

const mapRegion = (page: Page) => page.getByRole('region', { name: 'Map of listings' });
// What is `inert` is still found by its role and still counts as visible, so what a panel
// covers is checked by the attribute itself, on these or on an element around the control.
const header = (page: Page) => page.locator('header');
const mapSection = (page: Page) => page.locator('section[aria-label="Map of listings"]');
const inertAround = (locator: ReturnType<Page['locator']>) =>
  locator.locator('xpath=ancestor::*[@inert]');
const card = (page: Page) => page.getByRole('group', { name: 'Tapped on the map' });
const view = (page: Page, name: 'Map' | 'List' | 'Analysis') =>
  page.getByRole('radiogroup', { name: 'View' }).getByRole('radio', { name });
const filtersButton = (page: Page) => page.getByRole('button', { name: /^Filters/ });
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Filters' });
/** A choice of the filters, by its name alone: after it the button says how many it leaves. */
const choice = (page: Page, name: string) =>
  sheet(page).getByRole('button', { name: new RegExp(`^${name} [\\d.]+ listings?$`) });
/** A range of the filters: its chart, its slider and its two fields. */
const range = (page: Page, name: string) => sheet(page).getByRole('group', { name, exact: true });
const details = (page: Page) => page.getByRole('region', { name: 'Listing details' });

async function tapMarker(page: Page, locKey: string) {
  const point = await markerPoint(page, locKey);
  await page.touchscreen.tap(point.x, point.y);
}

type Point = { x: number; y: number };

/** From an element inside the filters, the box that scrolls them. */
const SCROLLER = 'xpath=ancestor::*[contains(@class, "overflow-y-auto")][1]';

/**
 * A finger put down at `from` and moved to `to` before it lifts, in one move to `via` first
 * when that is given. Playwright's touch screen only taps, so the touches go to the browser
 * directly; it scrolls and reports the pointer as it does for a real finger. With `rest` the
 * finger stays that many ms where it arrived before it lifts: lifted while it moves, it throws
 * what it scrolls, and in this emulated phone a strip that was thrown often stops between two
 * of the places it should stop at (one of plain CSS does too, with none of the app's code).
 */
async function drag(page: Page, from: Point, to: Point, via?: Point, rest = 0) {
  const client = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at: Point | null) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
  const steps = 8;
  const start = via ?? from;
  await touch('touchStart', from);
  if (via) {
    await touch('touchMove', via);
  }
  for (let step = 1; step <= steps; step++) {
    await touch('touchMove', {
      x: Math.round(start.x + ((to.x - start.x) * step) / steps),
      y: Math.round(start.y + ((to.y - start.y) * step) / steps),
    });
  }
  if (rest > 0) {
    await page.waitForTimeout(rest);
  }
  await touch('touchEnd', null);
  await client.detach();
}

/** The middle of an element, where a finger takes it. */
async function centreOfBox(locator: ReturnType<Page['locator']>): Promise<Point> {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error('The element has no box');
  }
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** True when the element covers the whole screen. */
async function coversScreen(page: Page, locator: ReturnType<Page['locator']>) {
  const box = await locator.boundingBox();
  const size = page.viewportSize();
  return (
    box !== null &&
    size !== null &&
    box.x === 0 &&
    box.y === 0 &&
    box.width === size.width &&
    box.height === size.height
  );
}

/** How far the page itself can scroll: it never should. */
function pageOverflow(page: Page) {
  // Against the screen that was asked for: a phone widens its window to hold what is too wide.
  return page.evaluate(
    (screen) => ({
      down: document.documentElement.scrollHeight - (screen?.height ?? 0),
      sideways: document.documentElement.scrollWidth - (screen?.width ?? 0),
    }),
    page.viewportSize(),
  );
}

test('the map and the list show one at a time, and the page itself never scrolls', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page);

  // The map first, with the count under it.
  await expect(mapRegion(page)).toBeVisible();
  await expect(view(page, 'Map')).toBeChecked();
  await expect(rows(page)).toHaveCount(0);
  const toList = mapRegion(page).getByRole('button', { name: 'See the list' });
  await expect(toList).toContainText(ALL);
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 });

  // The list takes the map's place; the address remembers it.
  await toList.tap();
  await expect(page).toHaveURL(/\?v=table$/);
  await expect(view(page, 'List')).toBeChecked();
  await expect(rows(page)).toHaveCount(100);
  // The button went with the map: the focus is on the first row.
  await expect(rows(page).first()).toBeFocused();
  await expect(sidePanel(page).getByRole('heading', { level: 2 })).toHaveText(ALL);
  await expect(mapSection(page)).toBeHidden();
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 });

  // A tap on the view already showing changes nothing; the other one goes back to the map.
  await view(page, 'List').tap();
  await expect(view(page, 'List')).toBeChecked();
  await view(page, 'Map').tap();
  await expect(page).toHaveURL(/\/$/);
  await expect(mapRegion(page)).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
  // The choice of the bar is still there, and keeps the focus when it brings the list.
  await view(page, 'List').tap();
  await expect(page).toHaveURL(/\?v=table$/);
  await expect(rows(page)).toHaveCount(100);
  await expect(view(page, 'List')).toBeFocused();
  await view(page, 'Map').tap();
  await expect(rows(page)).toHaveCount(0);
  // The screen changes at once and the address a moment later (an entry written less than
  // 50 ms after the one before it waits): Back before that would leave from the list's entry.
  await expect(page).toHaveURL(/\/$/);

  // Each change of view is a step of the history.
  await page.goBack();
  await expect(page).toHaveURL(/\?v=table$/);
  await expect(rows(page)).toHaveCount(100);
  expect(errors).toEqual([]);
});

test('a tap on a marker shows its card, and the card opens the listing over the whole screen', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page);
  await jumpTo(page, SINGLE, 17);

  await tapMarker(page, SINGLE_KEY);
  // The price is the rent plus the common expenses; the two parts are on a line of their own.
  await expect(card(page)).toContainText('$1.113.000');
  await expect(card(page).getByText('$940.000 + $173.000', { exact: true })).toHaveCSS(
    'display',
    'block',
  );
  await expect(card(page)).toContainText('1 bd · 2 ba · 46 m² · $24.196/m²');
  await expect(card(page).locator('img')).toBeVisible();
  expect(await pictureId(card(page).locator('img'))).toBe('000061-MLC00000000061_122026');
  // Nothing is open yet: the marker is only marked.
  await expect(details(page)).toHaveCount(0);
  await expect.poll(() => highlighted(page)).toEqual([`hover:${SINGLE_KEY}`]);
  await expect(page).toHaveURL(/\/$/);

  const open = card(page).locator('[data-map-card]');
  await open.tap();
  await expect(page).toHaveURL(/\?id=MOCK000061$/);
  await expect(details(page)).toBeFocused();
  await expect(details(page).getByRole('heading', { level: 2 })).toHaveText(
    '1 bedroom apartment in Las Condes',
  );
  expect(await coversScreen(page, details(page))).toBe(true);
  // What it covers cannot be reached.
  await expect(header(page)).toHaveAttribute('inert');
  await expect(mapSection(page)).toHaveAttribute('inert');
  await expect(inertAround(filtersButton(page))).toHaveCount(1);
  // The map under it stays where it was: nothing is selected on it.
  await expect.poll(() => highlighted(page)).toEqual([`hover:${SINGLE_KEY}`]);

  // Close returns to the map, on the card that opened it.
  await details(page).getByRole('button', { name: 'Close' }).tap();
  await expect(page).toHaveURL(/\/$/);
  await expect(details(page)).toBeHidden();
  await expect(open).toBeFocused();
  await expect(header(page)).not.toHaveAttribute('inert');
  await expect(inertAround(filtersButton(page))).toHaveCount(0);

  // So does the Back button of the phone. The listing is on screen before its entry is in the
  // history: Back before that would leave the app.
  await open.tap();
  await expect(details(page)).toBeVisible();
  await expect(page).toHaveURL(/\?id=MOCK000061$/);
  await page.goBack();
  await expect(details(page)).toBeHidden();
  await expect(card(page)).toBeVisible();

  // The card goes away with its own button, or with a tap on the map away from any marker.
  await card(page).getByRole('button', { name: 'Hide this card' }).tap();
  await expect(card(page)).toBeHidden();
  await expect.poll(() => highlighted(page)).toEqual([]);
  // Its button went with it: the focus is on the one under the map.
  await expect(mapRegion(page).getByRole('button', { name: 'See the list' })).toBeFocused();
  await tapMarker(page, SINGLE_KEY);
  await expect(card(page)).toBeVisible();
  await jumpTo(page, NOWHERE, 15);
  const box = await mapRegion(page).boundingBox();
  await page.touchscreen.tap((box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + 300);
  await expect(card(page)).toBeHidden();
  expect(errors).toEqual([]);
});

test('a marker tapped where the card will be is brought up above it', async ({ page }) => {
  await openApp(page);
  await jumpTo(page, SINGLE, 17);
  // The marker goes to the bottom edge of the map, where the card shows.
  const map = await mapRegion(page).boundingBox();
  const start = await markerPoint(page, SINGLE_KEY);
  const mapBottom = (map?.y ?? 0) + (map?.height ?? 0);
  await page.evaluate(
    (down) => (window as unknown as TestWindow).__test.map.panBy([0, -down], { duration: 0 }),
    mapBottom - 90 - start.y,
  );
  await whenIdle(page);

  await tapMarker(page, SINGLE_KEY);
  await expect(card(page)).toBeVisible();
  await whenIdle(page);
  // Its centre ends 20 px above the card, so the whole dot shows.
  const top = (await card(page).boundingBox())?.y ?? 0;
  expect(top - (await markerPoint(page, SINGLE_KEY)).y).toBeGreaterThan(19.5);
});

test("a building's card opens its list, and a listing opened there goes back to it", async ({
  page,
}) => {
  await openApp(page);
  await jumpTo(page, BUILDING, 17);

  await tapMarker(page, BUILDING_KEY);
  await expect(card(page)).toContainText('18 listings at this location');
  // From the cheapest to the dearest, common expenses included.
  await expect(card(page)).toContainText('$730.000 to $2.935.645');
  await card(page).locator('[data-map-card]').tap();
  await expect(page).toHaveURL(new RegExp(`\\?loc=${BUILDING_KEY}$`));

  const building = page.getByRole('region', { name: 'Listings at this location' });
  expect(await coversScreen(page, building)).toBe(true);
  await expect(rows(page)).toHaveCount(18);
  await rows(page).nth(1).tap();
  await expect(details(page)).toContainText('2 of 18');
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 });

  await details(page).getByRole('button', { name: '18 at this location' }).tap();
  await expect(rows(page)).toHaveCount(18);
  await expect(rows(page).nth(1)).toBeFocused();
  await building.getByRole('button', { name: 'Close' }).tap();
  await expect(page).toHaveURL(/\/$/);
  await expect(card(page)).toBeVisible();
});

test('a row of the list opens the listing, and closing it returns to that row', async ({
  page,
}) => {
  await openApp(page, '/?v=table');
  const scroller = sidePanel(page).locator('[data-rows]').locator('xpath=..');

  // The heading scrolls away with the rows.
  await scroller.evaluate((box) => box.scrollTo({ top: 1500 }));
  await expect(sidePanel(page).getByRole('heading', { level: 2 })).not.toBeInViewport();
  const ids = await rowIds(page);
  const row = sidePanel(page).locator(`[data-row="${ids[20]}"]`);
  await row.tap();
  await expect(page).toHaveURL(new RegExp(`\\?v=table&id=${ids[20]}$`));
  expect(await coversScreen(page, details(page))).toBe(true);
  await expect(details(page)).toContainText('21 of 1.177');

  await details(page).getByRole('button', { name: 'Close' }).tap();
  await expect(row).toBeFocused();
  await expect(row).toBeInViewport();

  // After Next, closing lands on the listing that was last open, scrolled into sight.
  await row.tap();
  for (let step = 0; step < 12; step++) {
    await details(page).getByRole('button', { name: 'Next listing' }).tap();
  }
  await expect(details(page)).toContainText('33 of 1.177');
  await details(page).getByRole('button', { name: 'Close' }).tap();
  const last = sidePanel(page).locator(`[data-row="${ids[32]}"]`);
  await expect(last).toBeFocused();
  await expect(last).toBeInViewport({ ratio: 1 });

  // The pages are turned at the end of the list too, and the next one starts at its top.
  await scroller.evaluate((box) => box.scrollTo({ top: box.scrollHeight }));
  await expect(sidePanel(page).getByRole('navigation', { name: 'Pages', exact: true })).toHaveCount(
    1,
  );
  const atEnd = sidePanel(page).getByRole('navigation', { name: 'Pages, at the end of the list' });
  await expect(atEnd).toContainText('1 of 12');
  await atEnd.getByRole('button', { name: 'Next' }).tap();
  await expect(page).toHaveURL(/\?v=table&p=2$/);
  await expect.poll(() => scroller.evaluate((box) => box.scrollTop)).toBe(0);
  expect(await rowIds(page)).not.toContain(ids[0]);
});

test('a row shows the rent plus the common expenses on its three lines, and the listing says it in full', async ({
  page,
}) => {
  await openApp(page, '/?v=table');
  const row = (id: string) => sidePanel(page).locator(`[data-row="${id}"]`);

  // As on a wide screen: the price, then the rent as it was published plus the common
  // expenses, or that there are none.
  await expect(row('MOCK000118')).toContainText('$1.377.024 UF 30,00 + $133.000');
  await expect(row('MOCK000195')).toContainText('$1.279.000 $1.070.000 + $209.000');
  await expect(row('MOCK000348')).toContainText('$3.470.000 rent only');
  await expect(row('MOCK000017')).toContainText('$1.534.296 UF 37,00 · rent only');
  // On a screen this narrow too, every row keeps its three lines: 81 px, the cover (60) with
  // the row's padding (20) and its hairline.
  const heights = await rows(page).evaluateAll((items) =>
    items.map((item) => Math.round(item.getBoundingClientRect().height)),
  );
  expect(heights).toHaveLength(100);
  expect(new Set(heights)).toEqual(new Set([81]));
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 });

  await row('MOCK000118').tap();
  await expect(details(page)).toContainText('$1.377.024 per month');
  await expect(details(page)).toContainText('Rent $1.244.024 + common expenses $133.000');
  await expect(page).toHaveURL(/\?v=table&id=MOCK000118$/);
  await details(page).getByRole('button', { name: 'Close' }).tap();
  await expect(page).toHaveURL(/\?v=table$/);

  await row('MOCK000348').tap();
  await expect(details(page)).toContainText('$3.470.000 per month');
  await expect(details(page)).toContainText(
    'No common expenses added: the price is the rent alone.',
  );
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 });
});

test('the type is a filter of the sheet, and a house says so on its card and in its row', async ({
  page,
}) => {
  await openApp(page);
  await filtersButton(page).tap();
  await expect(choice(page, 'Apartments')).toHaveText('Apartments1.061listings');
  await choice(page, 'Houses').tap();
  await expect(choice(page, 'Houses')).toHaveAttribute('aria-pressed', 'true');
  await expect(choice(page, 'Apartments')).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => query(page)).toEqual({ type: 'house' });
  await sheet(page).getByRole('button', { name: 'Show 116 listings' }).tap();
  await expect(sheet(page)).toBeHidden();

  await jumpTo(page, [-70.56399, -33.407817], 17); // MOCK000297
  await tapMarker(page, '-33.407817,-70.563990');
  await expect(card(page)).toContainText('$2.616.000');
  await expect(card(page).getByText('House', { exact: true })).toBeVisible();

  // In the list the longest price and three tags keep a row at its three lines.
  await page.goto('/?v=table&type=house&sort=total_clp.desc');
  await whenIdle(page);
  await expect(rows(page).first()).toContainText('$5.307.834 UF 128,00 · fees unread');
  await expect(rows(page).first().getByText('House', { exact: true })).toBeVisible();
  const heights = await rows(page).evaluateAll((items) =>
    items.map((item) => Math.round(item.getBoundingClientRect().height)),
  );
  expect(heights).toHaveLength(100);
  expect(new Set(heights)).toEqual(new Set([81]));
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 });
});

test('the filters open over the whole screen and act at once', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await expect(filtersButton(page)).toHaveText('Filters');

  await filtersButton(page).tap();
  // It slides up into place.
  await expect.poll(() => coversScreen(page, sheet(page))).toBe(true);
  const show = sheet(page).getByRole('button', { name: /^Show \d/ });
  await expect(show).toHaveText('Show 1.177 listings');
  const clear = sheet(page).getByRole('button', { name: 'Clear filters' });
  await expect(clear).toHaveAttribute('aria-disabled', 'true');

  // The same filters as the column of a wide screen, with the same results.
  await choice(page, '2 bedrooms').tap();
  await choice(page, '3 bedrooms').tap();
  await expect(show).toHaveText('Show 718 listings');
  const price = sheet(page).getByRole('slider', { name: 'Maximum: Price per month' });
  const to = range(page, 'Price per month').getByLabel('To', { exact: true });
  await to.fill('2000000');
  await to.press('Enter');
  await expect(show).toHaveText('Show 401 listings');
  await expect(price).toHaveAttribute('aria-valuetext', '$2.000.000');
  // Under its fields it says what the price is.
  await expect(
    sheet(page).getByText('Rent plus common expenses, when the listing states them.'),
  ).toBeVisible();
  await choice(page, 'Furnished').tap();
  await expect(show).toHaveText('Show 78 listings');
  const days = range(page, 'Days on market').getByLabel('To', { exact: true });
  await days.fill('90');
  await days.press('Enter');
  await expect(show).toHaveText('Show 26 listings');
  await expect
    .poll(() => query(page))
    .toEqual({ beds: '2,3', pmax: '2000000', furn: 'yes', dmax: '90' });

  // The button with the count closes the sheet on the map, which now holds those listings.
  await show.tap();
  await expect(sheet(page)).toBeHidden();
  await expect(filtersButton(page)).toHaveText('Filters (4)');
  await expect(mapRegion(page).getByRole('button', { name: 'See the list' })).toContainText(
    '26 homes for rent of 1.180 active listings',
  );

  // Everything set shows as set when the sheet opens again, and one button clears it.
  await filtersButton(page).tap();
  await expect(range(page, 'Days on market')).toContainText('up to 90 days');
  await expect(
    sheet(page).getByRole('slider', { name: 'Maximum: Days on market' }),
  ).toHaveAttribute('aria-valuetext', '90 days');
  await sheet(page).getByRole('button', { name: 'Show outliers' }).tap();
  await expect.poll(() => query(page).outl).toBe('true');
  const fresh = choice(page, 'New only');
  await fresh.tap();
  await expect(fresh).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => query(page).fresh).toBe('true');
  // Every button of the sheet has the same weight of letter, set or not, but the one that
  // closes it on the results. (The cross has no text.)
  const bolder = await sheet(page)
    .locator('button')
    .filter({ hasText: /./ })
    .evaluateAll((buttons) =>
      buttons
        .filter((button) => getComputedStyle(button).fontWeight !== '400')
        .map((button) => button.textContent),
    );
  expect(bolder).toEqual([await show.textContent()]);
  await clear.tap();
  await expect(show).toHaveText('Show 1.177 listings');
  await expect.poll(() => query(page)).toEqual({});

  // Esc, or the Back button where the browser reports it as a wish to close, closes the sheet.
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toBeHidden();
  await expect(filtersButton(page)).toBeFocused();
  await expect(filtersButton(page)).toHaveText('Filters');
  expect(errors).toEqual([]);
});

test('a zone is drawn with taps on the map, and cleared from the filters', async ({ page }) => {
  await openApp(page);
  await jumpTo(page, SINGLE, 17);
  const map = mapRegion(page);

  await map.getByRole('button', { name: 'Draw zone' }).tap();
  const strip = map.getByRole('group', { name: 'Drawing a zone' });
  const box = await map.boundingBox();
  const at = (x: number, y: number) => ({
    x: Math.round((box?.x ?? 0) + (box?.width ?? 0) * x),
    y: Math.round((box?.y ?? 0) + (box?.height ?? 0) * y),
  });
  // The first corner goes right on a marker, in the middle of the map; the others below
  // it, clear of the instructions that lie over the top.
  const onMarker = await markerPoint(page, SINGLE_KEY);
  for (const corner of [onMarker, at(0.85, 0.55), at(0.8, 0.85), at(0.2, 0.8)]) {
    await page.touchscreen.tap(corner.x, corner.y);
  }
  await expect(strip).toContainText('4 corners');
  // The marker under the first tap neither opened nor got a card: it was a corner.
  await expect(card(page)).toHaveCount(0);
  await expect(details(page)).toHaveCount(0);
  expect(await highlighted(page)).toEqual([]);
  await strip.getByRole('button', { name: 'Finish' }).tap();
  await expect(strip).toBeHidden();
  await expect.poll(() => Object.keys(query(page))).toEqual(['zone']);
  const toList = map.getByRole('button', { name: 'See the list' });
  await expect(toList).not.toContainText(ALL);
  await expect(filtersButton(page)).toHaveText('Filters (1)');

  await filtersButton(page).tap();
  await sheet(page).getByRole('button', { name: 'Clear zone' }).tap();
  await expect.poll(() => query(page)).toEqual({});
  await sheet(page).getByRole('button', { name: 'Show 1.177 listings' }).tap();
  await expect(toList).toContainText(ALL);
});

test('a link to a listing opens it over the whole screen, and sign out works after closing it', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page, '/?id=MOCK000004');

  expect(await coversScreen(page, details(page))).toBe(true);
  await expect(details(page)).toContainText('MOCK000004');
  // A listing of a building links to the others there.
  await details(page).getByRole('button', { name: '18 listings at this location' }).tap();
  await expect(rows(page)).toHaveCount(18);
  await page.getByRole('button', { name: 'Close' }).tap();

  // Back on the map, which marks nothing and shows no card: the focus is on the button
  // under it.
  await expect(mapRegion(page)).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  await expect(mapRegion(page).getByRole('button', { name: 'See the list' })).toBeFocused();
  await page.getByRole('button', { name: 'Account' }).tap();
  await page.getByRole('button', { name: 'Sign out' }).tap();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a swipe moves a listing's pictures one at a time, and their two buttons are the size of a finger", async ({
  page,
}) => {
  const errors = collectErrors(page);
  // MOCK000061 has nine pictures.
  await openApp(page, '/?id=MOCK000061');
  const strip = details(page).getByRole('group', { name: 'Pictures' });
  const counter = details(page).getByText(/^\d+ \/ \d+$/);
  const previous = details(page).getByRole('button', { name: 'Previous picture' });
  const next = details(page).getByRole('button', { name: 'Next picture' });
  /** Where the strip is, counted in pictures from 0: a whole number once it rests on one. */
  const restsOn = () => strip.evaluate((box) => box.scrollLeft / box.clientWidth);
  await expect(counter).toHaveText('1 / 9');

  for (const button of [previous, next]) {
    const box = await button.boundingBox();
    expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44);
  }
  // They are tapped before any swipe: the first tap after a moving finger makes no click here.
  await next.tap();
  await expect(counter).toHaveText('2 / 9');
  await expect.poll(restsOn).toBe(1);
  await previous.tap();
  await expect(counter).toHaveText('1 / 9');
  await expect.poll(restsOn).toBe(0);

  // A finger across the picture and lifted where it stopped: `by` px to the left, or to the
  // right when that is negative.
  const at = await centreOfBox(strip);
  const swipe = (by: number) =>
    drag(page, { x: at.x + by / 2, y: at.y }, { x: at.x - by / 2, y: at.y }, undefined, 200);

  // More than half of the picture's 356 px: the next one. The count follows the strip.
  await swipe(220);
  await expect(counter).toHaveText('2 / 9');
  await expect.poll(restsOn).toBe(1);
  // Nearly all of it: still one picture.
  await swipe(320);
  await expect(counter).toHaveText('3 / 9');
  await expect.poll(restsOn).toBe(2);
  // Never more than the picture in sight and its two neighbours.
  await expect(strip.locator('img')).toHaveCount(3);
  // And back, to the right.
  await swipe(-220);
  await expect(counter).toHaveText('2 / 9');
  await expect.poll(restsOn).toBe(1);
  // A finger that does not get halfway leaves the picture where it was.
  await swipe(100);
  await expect.poll(restsOn).toBe(1);
  await expect(counter).toHaveText('2 / 9');

  // The strip scrolls sideways only: a finger that goes up on the picture scrolls the panel.
  const scroller = strip.locator(SCROLLER);
  await drag(page, at, { x: at.x, y: at.y - 150 }, undefined, 200);
  await expect.poll(() => scroller.evaluate((box) => box.scrollTop)).toBeGreaterThan(100);
  expect(await restsOn()).toBe(1);
  // It all happened inside the panel, which still covers the screen: the page did not scroll.
  expect(await coversScreen(page, details(page))).toBe(true);
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 });
  expect(errors).toEqual([]);
});

test('a tap next to a marker counts as a tap on it', async ({ page }) => {
  await openApp(page);
  await jumpTo(page, SINGLE, 17);
  const marker = await markerPoint(page, SINGLE_KEY);

  // 20 px from its centre: off the dot and off the circle that takes a pointer, but a finger.
  await page.touchscreen.tap(marker.x + 20, marker.y);
  await expect(card(page)).toContainText('$1.113.000');
  // Just beyond that reach (22 px) it is a tap on the map, which takes the card away. On the
  // other side of the marker: a second tap within 30 px of the first is a double tap, which
  // zooms the map and is no tap at all.
  await page.touchscreen.tap(marker.x - 24, marker.y);
  await expect(card(page)).toHaveCount(0);
});

test('a card goes for good when the filters or a wide screen take its marker away', async ({
  page,
}) => {
  await openApp(page);
  await jumpTo(page, SINGLE, 17);
  await tapMarker(page, SINGLE_KEY);
  await expect(card(page)).toContainText('1 bd');

  // The tapped listing has one bedroom: asking for three takes it off the map.
  await filtersButton(page).tap();
  await choice(page, '3 bedrooms').tap();
  await sheet(page)
    .getByRole('button', { name: /^Show \d/ })
    .tap();
  await expect(sheet(page)).toBeHidden();
  await expect(card(page)).toHaveCount(0);
  await expect.poll(() => highlighted(page)).toEqual([]);
  // It does not come back on its own when the listing does.
  await filtersButton(page).tap();
  await sheet(page).getByRole('button', { name: 'Clear filters' }).tap();
  await sheet(page).getByRole('button', { name: 'Show 1.177 listings' }).tap();
  await expect(sheet(page)).toBeHidden();
  await whenIdle(page);
  await expect(card(page)).toHaveCount(0);
  expect(await highlighted(page)).toEqual([]);

  // Nor when the screen grows into the wide layout and shrinks back.
  await tapMarker(page, SINGLE_KEY);
  await expect(card(page)).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(page.getByRole('radio', { name: 'Table' })).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  await expect(rows(page)).toHaveCount(100);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(filtersButton(page)).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
  await expect(card(page)).toHaveCount(0);
  await expect.poll(() => highlighted(page)).toEqual([]);
});

test('in the filters a finger on the track of a slider scrolls, and only a thumb moves it', async ({
  page,
}) => {
  await openApp(page);
  await filtersButton(page).tap();
  await expect.poll(() => coversScreen(page, sheet(page))).toBe(true);
  const show = sheet(page).getByRole('button', { name: /^Show \d/ });
  const track = await sheet(page).locator('[data-slot="slider"]').first().boundingBox();
  const middle = (track?.y ?? 0) + (track?.height ?? 0) / 2;
  const along = (share: number) => ({
    x: (track?.x ?? 0) + (track?.width ?? 0) * share,
    y: middle,
  });

  // A tap on the track, nearer to the upper thumb, sets no maximum.
  await page.touchscreen.tap(along(0.75).x, along(0.75).y);
  // A finger that lands on it and moves up scrolls the filters, as anywhere else in them.
  const scroller = sheet(page).locator('[data-slot="slider"]').first().locator(SCROLLER);
  await drag(page, along(0.6), { x: along(0.6).x, y: middle - 220 });
  await expect.poll(() => scroller.evaluate((box) => box.scrollTop)).toBeGreaterThan(100);
  await expect(show).toHaveText('Show 1.177 listings');
  await scroller.evaluate((box) => box.scrollTo({ top: 0 }));

  // So does a finger that lands on a thumb and goes up: the thumb stays where it is, the
  // whole way. Where it ends says nothing (the slider puts it back when the browser takes the
  // finger for a scroll), so every value it says on the way is kept.
  const thumb = sheet(page).getByRole('slider', { name: 'Minimum: Price per month' });
  const centreOf = () => centreOfBox(thumb);
  const said = await thumb.evaluateHandle((element) => {
    const texts: string[] = [];
    new MutationObserver(() => {
      texts.push(element.getAttribute('aria-valuetext') ?? '');
    }).observe(element, { attributes: true, attributeFilter: ['aria-valuetext'] });
    return texts;
  });
  const resting = await centreOf();
  await drag(page, resting, { x: resting.x, y: resting.y - 200 });
  await expect.poll(() => scroller.evaluate((box) => box.scrollTop)).toBeGreaterThan(100);
  expect(await said.jsonValue()).toEqual([]);
  await expect(thumb).toHaveAttribute('aria-valuetext', 'No minimum');
  await expect(show).toHaveText('Show 1.177 listings');
  await scroller.evaluate((box) => box.scrollTo({ top: 0 }));

  // A finger that starts sideways moves the thumb, and when it then goes up the browser takes
  // it for a scroll and tells the slider no more: the thumb goes back to the filter.
  const again = await centreOf();
  const aside = { x: again.x + 8, y: again.y };
  await drag(page, again, { x: aside.x, y: aside.y - 200 }, aside);
  await expect.poll(() => scroller.evaluate((box) => box.scrollTop)).toBeGreaterThan(100);
  await expect(thumb).toHaveAttribute('aria-valuetext', 'No minimum');
  // It moved, and it came back.
  const moved = await said.jsonValue();
  expect(moved.length).toBeGreaterThan(1);
  expect(moved[0]).toMatch(/^\$[\d.]+$/);
  expect(moved.at(-1)).toBe('No minimum');
  await expect(show).toHaveText('Show 1.177 listings');
  await scroller.evaluate((box) => box.scrollTo({ top: 0 }));

  // The lower thumb, taken by its edge (18 px from its centre), follows the finger.
  const centre = await centreOf();
  await drag(page, { x: centre.x + 18, y: centre.y }, { x: centre.x + 138, y: centre.y });
  await expect.poll(() => Object.keys(query(page))).toEqual(['pmin']);
  await expect(show).not.toHaveText('Show 1.177 listings');
  // Nothing scrolled while the thumb moved.
  expect(await scroller.evaluate((box) => box.scrollTop)).toBe(0);
});

/** Opens the filters on the days range; the centre of its lower thumb, under the upper one. */
async function stackedThumbs(page: Page, address: string): Promise<Point> {
  await openApp(page, address);
  await filtersButton(page).tap();
  await expect.poll(() => coversScreen(page, sheet(page))).toBe(true);
  const lower = sheet(page).getByRole('slider', { name: 'Minimum: Days on market' });
  await lower.scrollIntoViewIfNeeded();
  const low = await centreOfBox(lower);
  const high = await centreOfBox(
    sheet(page).getByRole('slider', { name: 'Maximum: Days on market' }),
  );
  // Closer than a fingertip can tell apart (20 px): for a finger they are one knob.
  expect(high.x - low.x).toBeGreaterThan(0);
  expect(high.x - low.x).toBeLessThan(20);
  return low;
}

test('two thumbs that are one knob for a finger: one at its end leaves the move to the other', async ({
  page,
}) => {
  // "Up to 3 days": the lower thumb is at its end of the track, where it could only go over
  // the upper one and swap places with it. A finger on its centre that goes right raises
  // the limit, and no minimum appears.
  const low = await stackedThumbs(page, '/?dmax=3');
  await drag(page, low, { x: low.x + 80, y: low.y });
  await expect.poll(() => Number(query(page).dmax)).toBeGreaterThan(3);
  expect(Object.keys(query(page))).toEqual(['dmax']);
});

test('two thumbs that are one knob for a finger: to the left the lower one goes', async ({
  page,
}) => {
  const low = await stackedThumbs(page, '/?dmin=40&dmax=41');
  await drag(page, low, { x: low.x - 60, y: low.y });
  await expect.poll(() => Number(query(page).dmin)).toBeLessThan(40);
  expect(query(page).dmax).toBe('41');
});

test('two thumbs that are one knob for a finger: to the right the upper one goes', async ({
  page,
}) => {
  // From the same spot as to the left: the centre of the lower thumb.
  const low = await stackedThumbs(page, '/?dmin=40&dmax=41');
  await drag(page, low, { x: low.x + 60, y: low.y });
  await expect.poll(() => Number(query(page).dmax)).toBeGreaterThan(41);
  expect(query(page).dmin).toBe('40');
});

test('of two thumbs close together, the one nearest to the finger moves', async ({ page }) => {
  // $200.000 apart on a track that runs from $500.000 to $3.700.000.
  await openApp(page, '/?pmin=1000000&pmax=1200000');
  await filtersButton(page).tap();
  await expect.poll(() => coversScreen(page, sheet(page))).toBe(true);
  const lower = sheet(page).getByRole('slider', { name: 'Minimum: Price per month' });
  const upper = sheet(page).getByRole('slider', { name: 'Maximum: Price per month' });

  // Each thumb takes a finger in a square of 44 px, and here they are closer than half of
  // that: at the centre of the lower thumb the finger is on the square of the upper one,
  // which lies over it. They are further apart than a fingertip: two knobs, not one.
  const low = await centreOfBox(lower);
  const high = await centreOfBox(upper);
  expect(high.x - low.x).toBeGreaterThan(20);
  expect(high.x - low.x).toBeLessThan(23);
  const under = await page.evaluate(
    (at) => document.elementFromPoint(at.x, at.y)?.getAttribute('aria-label'),
    low,
  );
  expect(under).toBe('Maximum: Price per month');

  // The lower thumb is the one that goes left with the finger; the upper one stays.
  await drag(page, low, { x: low.x - 40, y: low.y });
  await expect.poll(() => Number(query(page).pmin)).toBeLessThan(1_000_000);
  expect(query(page).pmax).toBe('1200000');
  await expect(upper).toHaveAttribute('aria-valuetext', '$1.200.000');

  // And a finger at the centre of the upper thumb takes that one.
  const before = query(page).pmin;
  const top = await centreOfBox(upper);
  await drag(page, top, { x: top.x + 60, y: top.y });
  await expect.poll(() => Number(query(page).pmax)).toBeGreaterThan(1_200_000);
  expect(query(page).pmin).toBe(before);
});

test('the list shows again with the focus on a row that is in sight', async ({ page }) => {
  await openApp(page, '/?v=table');
  const scroller = sidePanel(page).locator('[data-rows]').locator('xpath=..');
  const toList = mapRegion(page).getByRole('button', { name: 'See the list' });
  const ids = await rowIds(page);
  /** How far the list is scrolled, its first row that shows whole, and the row with the focus. */
  const inSight = () =>
    scroller.evaluate((box) => {
      const frame = box.getBoundingClientRect();
      const whole = [...box.querySelectorAll<HTMLElement>('[data-row]')].filter((row) => {
        const at = row.getBoundingClientRect();
        return at.top >= frame.top && at.bottom <= frame.bottom;
      });
      return {
        scrolled: box.scrollTop,
        first: whole[0]?.dataset.row ?? null,
        focused: (document.activeElement as HTMLElement | null)?.dataset.row ?? null,
      };
    });

  // The row in the Tab order is in sight (the third, opened and closed): it gets the focus
  // back, not the first row of the screen.
  const third = sidePanel(page).locator(`[data-row="${ids[2]}"]`);
  await third.tap();
  await expect(page).toHaveURL(new RegExp(`\\?v=table&id=${ids[2]}$`));
  await details(page).getByRole('button', { name: 'Close' }).tap();
  await expect(third).toBeFocused();
  await expect(page).toHaveURL(/\?v=table$/);
  await view(page, 'Map').tap();
  await expect(page).toHaveURL(/\/$/);
  await toList.tap();
  await expect(page).toHaveURL(/\?v=table$/);
  await expect(third).toBeFocused();
  expect((await inSight()).first).toBe(ids[0]);

  // The list is left scrolled and shows again as it was: the row in the Tab order is far
  // above the screen.
  await scroller.evaluate((box) => box.scrollTo({ top: 485 }));
  await view(page, 'Map').tap();
  await expect(page).toHaveURL(/\/$/);
  await toList.tap();
  await expect(page).toHaveURL(/\?v=table$/);
  await expect(sidePanel(page).locator('[data-row]:focus')).toHaveCount(1);
  const left = await inSight();
  expect(left.scrolled).toBe(485);
  expect(left.first).not.toBe(ids[2]);
  expect(left.focused).toBe(left.first);

  // The rows change while the map shows, so the list is back at its top; the row in the Tab
  // order, the one opened last, is forty rows down.
  await scroller.evaluate((box) => box.scrollTo({ top: 0 }));
  const far = sidePanel(page).locator(`[data-row="${ids[40]}"]`);
  await far.tap();
  await expect(page).toHaveURL(new RegExp(`\\?v=table&id=${ids[40]}$`));
  await details(page).getByRole('button', { name: 'Close' }).tap();
  await expect(far).toBeFocused();
  await view(page, 'Map').tap();
  await expect(page).toHaveURL(/\/$/);
  await filtersButton(page).tap();
  await sheet(page).getByRole('button', { name: 'Show outliers' }).tap();
  await sheet(page)
    .getByRole('button', { name: /^Show \d/ })
    .tap();
  await expect(sheet(page)).toBeHidden();
  await toList.tap();
  await expect.poll(() => query(page)).toEqual({ v: 'table', outl: 'true' });
  await expect(rows(page).first()).toBeFocused();
  // The row of before is still on this page, out of sight.
  await expect(far).toHaveAttribute('tabindex', '-1');
  expect((await inSight()).scrolled).toBe(0);
});

test('the days on market are a range of the filters, with a note on the listings without a date', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page);
  await filtersButton(page).tap();
  await expect.poll(() => coversScreen(page, sheet(page))).toBe(true);
  const show = sheet(page).getByRole('button', { name: /^Show \d/ });
  const lower = sheet(page).getByRole('slider', { name: 'Minimum: Days on market' });
  const upper = sheet(page).getByRole('slider', { name: 'Maximum: Days on market' });
  const days = range(page, 'Days on market');
  const from = days.getByLabel('From', { exact: true });
  const to = days.getByLabel('To', { exact: true });
  const note = days.getByText(/no known date/);

  // Its two fields and its note are there.
  await expect(from).toHaveValue('');
  await expect(to).toHaveValue('');
  await expect(lower).toHaveAttribute('aria-valuetext', 'No minimum');
  await expect(upper).toHaveAttribute('aria-valuetext', 'No limit');
  await expect(note).toHaveText('30 listings have no known date and never match.');
  await expect(from).toHaveAccessibleDescription(/^30 listings have no known date/);

  // By its fields.
  await to.fill('7');
  await to.press('Enter');
  await expect(show).toHaveText('Show 183 listings');
  await expect(upper).toHaveAttribute('aria-valuetext', '7 days');
  await expect.poll(() => query(page)).toEqual({ dmax: '7' });
  await from.fill('1');
  await from.press('Enter');
  await expect(show).toHaveText('Show 143 listings');
  await expect(lower).toHaveAttribute('aria-valuetext', '1 day');
  await expect.poll(() => query(page)).toEqual({ dmin: '1', dmax: '7' });

  // The note counts the listings without a date that the other filters keep.
  const fiveOrMore = choice(page, '5\\+ bedrooms');
  const four = choice(page, '4 bedrooms');
  await fiveOrMore.tap();
  await expect(note).toHaveText('1 listing has no known date and never matches.');
  // Every listing with four bedrooms has a date: there is nothing to say.
  await fiveOrMore.tap();
  await four.tap();
  await expect(show).toHaveText('Show 7 listings');
  await expect(note).toHaveCount(0);
  await four.tap();
  await expect(note).toHaveText('30 listings have no known date and never match.');

  // It counts as one filter, shows as set when the sheet opens again, and is cleared with
  // the others.
  await show.tap();
  await expect(sheet(page)).toBeHidden();
  await expect(filtersButton(page)).toHaveText('Filters (1)');
  await filtersButton(page).tap();
  await expect(days).toContainText('1 day to 7 days');
  await expect(from).toHaveValue('1');
  await expect(to).toHaveValue('7');
  await sheet(page).getByRole('button', { name: 'Clear filters' }).tap();
  await expect.poll(() => query(page)).toEqual({});
  await expect(show).toHaveText('Show 1.177 listings');
  await expect(from).toHaveValue('');
  await expect(lower).toHaveAttribute('aria-valuetext', 'No minimum');

  // By its slider: a finger takes the lower thumb along the track. (Last in this test: the
  // emulated phone takes the first tap after a finger lifted in mid move as the end of
  // that move, and makes no click of it.)
  await lower.scrollIntoViewIfNeeded();
  const thumb = await centreOfBox(lower);
  await drag(page, thumb, { x: thumb.x + 120, y: thumb.y });
  await expect.poll(() => Object.keys(query(page))).toEqual(['dmin']);
  // The track ends at 90 days, so every day is within a finger's reach: 120 px are a month.
  expect(Number(query(page).dmin)).toBeGreaterThan(15);
  expect(Number(query(page).dmin)).toBeLessThan(60);
  await expect(lower).toHaveAttribute('aria-valuetext', /^[\d.]+ days$/);
  await expect(upper).toHaveAttribute('aria-valuetext', 'No limit');
  await expect(from).toHaveValue(query(page).dmin ?? '');
  await expect(show).toHaveText(/^Show \d+ listings$/);
  expect(errors).toEqual([]);
});

test('a change of the count is said with the filters closed too', async ({ page }) => {
  await openApp(page, '/?v=table');
  // The line a screen reader hears. It is in the page, so it is there with the sheet closed.
  const said = page.locator('[data-results-said]');
  await expect(said).toHaveText('1.177 of 1.180 listings match.');
  await sidePanel(page).getByRole('button', { name: 'Show outliers' }).tap();
  await expect(said).toHaveText('1.180 of 1.180 listings match.');

  // The same line, and only that one, while the sheet is open.
  await filtersButton(page).tap();
  await choice(page, '3 bedrooms').tap();
  await expect(sheet(page).getByRole('button', { name: /^Show \d/ })).toHaveText(
    'Show 315 listings',
  );
  await expect(said).toHaveCount(1);
  await expect(said).toHaveText('315 of 1.180 listings match.');
});

test('a listing is marked in its panel; its row shows the signs, and the filters have the views', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page, '/?v=table');
  const row = (id: string) => sidePanel(page).locator(`[data-row="${id}"]`);
  const heightOf = (id: string) =>
    row(id).evaluate((item) => Math.round(item.getBoundingClientRect().height));
  // A row of the phone has no buttons next to it: they are in the panel it opens.
  await expect(sidePanel(page).getByRole('button', { name: 'Favourite' })).toHaveCount(0);

  await row('MOCK000118').tap();
  const favourite = details(page).getByRole('button', { name: 'Favourite' });
  await favourite.tap();
  await expect(favourite).toHaveAttribute('aria-pressed', 'true');
  await details(page).getByRole('textbox', { name: 'Note' }).fill('Call on Monday');
  await expect(details(page).getByText('Saved', { exact: true })).toBeVisible();
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 });
  await details(page).getByRole('button', { name: 'Close' }).tap();

  // The signs are in the row's third line, and the row keeps its height.
  await expect(row('MOCK000118')).toContainText('Favourite');
  await expect(row('MOCK000118')).toContainText('Has a note');
  await expect(row('MOCK000195')).not.toContainText('Favourite');
  expect(await heightOf('MOCK000118')).toBe(81);

  // The views of the marks are a choice of the filters.
  await filtersButton(page).tap();
  await expect.poll(() => coversScreen(page, sheet(page))).toBe(true);
  await sheet(page).getByRole('combobox', { name: 'My marks' }).tap();
  await page.getByRole('option', { name: 'Favourites', exact: true }).tap();
  const show = sheet(page).getByRole('button', { name: /^Show \d/ });
  await expect(show).toHaveText('Show 4 listings');
  await show.tap();
  await expect(sheet(page)).toBeHidden();
  await expect(filtersButton(page)).toHaveText('Filters (1)');
  await expect(sidePanel(page).getByRole('heading', { level: 2 })).toHaveText('4 favourites');
  // One the portal no longer lists says since when, in a row of the same height.
  await expect(row('MOCK000130')).toContainText('Not seen since');
  await expect(row('MOCK000130')).toContainText('Has a note');
  expect(await heightOf('MOCK000130')).toBe(81);
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 });
  // On the narrowest screens that tag is cut where a row has others: the list does not become
  // wider than the screen.
  const size = page.viewportSize() ?? { width: 390, height: 844 };
  await page.setViewportSize({ width: 320, height: size.height });
  await expect(row('MOCK000071').getByText('Furnished', { exact: true })).toBeInViewport({
    ratio: 1,
  });
  expect(
    await rows(page)
      .first()
      .evaluate((item) => {
        const box = item.closest('[data-rows]');
        return box ? box.scrollWidth - box.clientWidth : -1;
      }),
  ).toBe(0);
  await page.setViewportSize(size);

  // Discarded from its panel, a listing leaves the list; "Undo" is the size of a finger.
  await page.goto('/?v=table');
  await whenIdle(page);
  await row('MOCK000195').tap();
  await details(page).getByRole('button', { name: 'Discard' }).tap();
  await expect(details(page)).toBeHidden();
  await expect(row('MOCK000195')).toHaveCount(0);
  const undo = page.locator('[data-sonner-toast]').getByRole('button', { name: 'Undo' });
  await expect
    .poll(async () => {
      const box = await undo.boundingBox();
      return Math.min(box?.width ?? 0, box?.height ?? 0);
    })
    .toBeGreaterThanOrEqual(44);
  await undo.tap();
  await expect(row('MOCK000195')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('a message about a mark comes up above the bar under the map', async ({ page }) => {
  await openApp(page);
  await jumpTo(page, SINGLE, 17);
  await tapMarker(page, SINGLE_KEY);
  await card(page).locator('[data-map-card]').tap();
  await details(page).getByRole('button', { name: 'Discard' }).tap();
  await expect(details(page)).toBeHidden();
  // Its marker left the map, and the card with it.
  await expect(card(page)).toBeHidden();

  const message = page.locator('[data-sonner-toast]').filter({ hasText: 'Listing discarded.' });
  const seeList = mapRegion(page).getByRole('button', { name: 'See the list' });
  await expect(seeList).toBeFocused();
  // The message slides into place: how far it ends above the button, once it is there.
  await expect
    .poll(async () => {
      const [above, below] = [await message.boundingBox(), await seeList.boundingBox()];
      return above && below ? below.y - (above.y + above.height) : -1;
    })
    .toBeGreaterThanOrEqual(0);
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 });

  // With listings picked, their bar is under that one: the message goes up with it.
  await page.goto('/?cmp=MOCK000118,MOCK000216');
  await whenIdle(page);
  await page.keyboard.press('Escape');
  await page.goto('/?id=MOCK000230');
  await whenIdle(page);
  await details(page).getByRole('button', { name: 'Discard' }).tap();
  await expect(seeList).toBeVisible();
  await expect
    .poll(async () => {
      const [above, below] = [await message.boundingBox(), await seeList.boundingBox()];
      return above && below ? below.y - (above.y + above.height) : -1;
    })
    .toBeGreaterThanOrEqual(0);
});

test('a message that lies over the filters is answered there, and the filters stay open', async ({
  page,
}) => {
  await openApp(page, '/?v=table');
  const row = sidePanel(page).locator('[data-row="MOCK000118"]');
  await row.tap();
  await page.evaluate(() => (window as unknown as TestWindow).__test.failNextWrite());
  await details(page).getByRole('button', { name: 'Favourite' }).tap();
  const notSaved = page
    .locator('[data-sonner-toast]')
    .filter({ hasText: 'The change could not be saved.' });
  await expect(notSaved).toBeVisible();
  await details(page).getByRole('button', { name: 'Close' }).tap();
  await expect(row).not.toContainText('Favourite');

  await filtersButton(page).tap();
  await expect.poll(() => coversScreen(page, sheet(page))).toBe(true);
  // The filters hide the rest of the page from a screen reader, the message too, so its
  // button is found by what it is and not by its role.
  await notSaved.locator('button[data-action]').tap();
  await expect(notSaved).toHaveCount(0);
  await expect(sheet(page)).toBeVisible();

  await sheet(page)
    .getByRole('button', { name: /^Show \d/ })
    .tap();
  await expect(sheet(page)).toBeHidden();
  await expect(row).toContainText('Favourite');
});

/**
 * The controls a finger must reach, with their sizes. MapLibre's own credit line is left out, and
 * so is what only the Tab key brings in sight (the way past the map, 1 px until then).
 * A control may take the touch in a square larger than what it draws (the thumb of a slider
 * does, with an `::after` that reaches out of it): then the square is what is measured.
 */
function tapTargets(page: Page) {
  return page.evaluate(() => {
    const controls = document.querySelectorAll<HTMLElement>(
      'button, a[href], input, textarea, [role="slider"]',
    );
    return [...controls]
      .filter(
        (control) =>
          !control.closest('.maplibregl-ctrl, [inert]') &&
          control.checkVisibility({ visibilityProperty: true }) &&
          control.offsetWidth > 1,
      )
      .map((control) => {
        const box = control.getBoundingClientRect();
        const around = getComputedStyle(control, '::after');
        const reaches = around.content !== 'none' && around.position === 'absolute';
        const size = (own: number, reach: string) =>
          reaches ? Math.max(own, Number.parseFloat(reach) || 0) : own;
        // A thumb sits in a slider that lets touches through: it must take them itself.
        const taken =
          !control.matches('[role="slider"]') || getComputedStyle(control).pointerEvents !== 'none';
        const name = control.getAttribute('aria-label') ?? control.textContent?.trim().slice(0, 40);
        return {
          name: `${control.tagName.toLowerCase()} "${name}"`,
          width: taken ? size(box.width, around.width) : 0,
          height: taken ? size(box.height, around.height) : 0,
        };
      });
  });
}

test('every control is at least 44 px high and wide', async ({ page }) => {
  const tooSmall = async () =>
    (await tapTargets(page)).filter(({ width, height }) => width < 44 || height < 44);

  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  expect(await tooSmall()).toEqual([]);

  // The map, with a card and with the drawing of a zone.
  await openApp(page);
  await jumpTo(page, SINGLE, 17);
  await tapMarker(page, SINGLE_KEY);
  await expect(card(page)).toBeVisible();
  expect((await tapTargets(page)).length).toBeGreaterThan(6);
  expect(await tooSmall()).toEqual([]);
  await mapRegion(page).getByRole('button', { name: 'Draw zone' }).tap();
  await expect(mapRegion(page).getByRole('group', { name: 'Drawing a zone' })).toBeVisible();
  expect(await tooSmall()).toEqual([]);
  await page.getByRole('button', { name: 'Use the visible map' }).tap();
  await expect(mapRegion(page).getByRole('button', { name: 'Clear zone' })).toBeVisible();
  expect(await tooSmall()).toEqual([]);

  // The filters.
  await filtersButton(page).tap();
  // The sheet slides up, and on its way a size reads a hair under what it is.
  await expect.poll(() => coversScreen(page, sheet(page))).toBe(true);
  expect((await tapTargets(page)).length).toBeGreaterThan(30);
  expect(await tooSmall()).toEqual([]);
  await sheet(page).getByRole('button', { name: 'Clear filters' }).tap();
  await page.keyboard.press('Escape');

  // The list, a listing and a building.
  await view(page, 'List').tap();
  await expect(rows(page)).toHaveCount(100);
  expect(await tooSmall()).toEqual([]);
  await sidePanel(page).getByRole('combobox', { name: 'Order' }).tap();
  await expect(page.getByRole('option')).toHaveCount(8);
  // The list grows into place: its options are measured once it has.
  await expect
    .poll(() =>
      page
        .getByRole('option')
        .evaluateAll((options) =>
          Math.min(...options.map((option) => option.getBoundingClientRect().height)),
        ),
    )
    .toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Escape');
  await page.goto('/?v=table&id=MOCK000004');
  await whenIdle(page);
  await expect(details(page)).toBeVisible();
  expect(await tooSmall()).toEqual([]);
  await details(page).getByRole('button', { name: '18 listings at this location' }).tap();
  await expect(rows(page)).toHaveCount(18);
  expect(await tooSmall()).toEqual([]);
  await rows(page).first().tap();
  await expect(details(page)).toContainText('1 of 18');
  expect(await tooSmall()).toEqual([]);

  // The analysis, and the comparison with its bar.
  await page.goto('/?v=table&tab=analysis');
  await whenIdle(page);
  expect(await tooSmall()).toEqual([]);
  await page.goto('/?cmp=MOCK000118,MOCK000216');
  await whenIdle(page);
  await expect.poll(() => coversScreen(page, comparison(page))).toBe(true);
  expect(await tooSmall()).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(comparison(page)).toHaveCount(0);
  await expect(tray(page)).toBeVisible();
  expect(await tooSmall()).toEqual([]);
});

test('the header has the choice of the mode in the room it had, and the sales show on every part of the phone', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page);
  // One line: the name, the choice and the account.
  const bar = await header(page).boundingBox();
  expect(bar?.height).toBe(56);

  await mode(page, 'Sale').tap();
  await whenIdle(page);
  const toList = mapRegion(page).getByRole('button', { name: 'See the list' });
  await expect(toList).toContainText('599 homes for sale of 600 active listings');
  expect((await header(page).boundingBox())?.height).toBe(56);

  // Its card: the pesos on a line of their own, and nothing about fees.
  await jumpTo(page, [-70.613914, -33.42271], 17); // SALE100021
  await tapMarker(page, '-33.422710,-70.613914');
  await expect(card(page).getByText('$4.561.419.500', { exact: true })).toHaveCSS(
    'display',
    'block',
  );
  await expect(card(page)).toContainText('UF 110.000');

  // The filters: the price is not one per month, and there is no furnishing to choose.
  await filtersButton(page).tap();
  await expect.poll(() => coversScreen(page, sheet(page))).toBe(true);
  await expect(range(page, 'Price')).toBeVisible();
  await expect(range(page, 'Price per month')).toHaveCount(0);
  await expect(choice(page, 'New only')).toBeVisible();
  await expect(choice(page, 'Furnished')).toHaveCount(0);
  await sheet(page).getByRole('button', { name: 'Show 599 listings' }).tap();
  await expect(sheet(page)).toBeHidden();

  // An open listing covers the choice with the rest of the header.
  await view(page, 'List').tap();
  await rows(page).first().tap();
  await expect(details(page)).toBeVisible();
  await expect(header(page)).toHaveAttribute('inert');
  await details(page).getByRole('button', { name: 'Close' }).tap();

  // Back in the rents, the list is still the view.
  await mode(page, 'Rent').tap();
  await expect(sidePanel(page).getByRole('heading', { level: 2 })).toHaveText(ALL);
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 });
  expect(errors).toEqual([]);
});

test('the button under the map says that the sales were not loaded, and a tap on it tries again', async ({
  page,
}) => {
  await openApp(page);
  await page.evaluate(() => (window as unknown as TestWindow).__test.failNextListings());
  await mode(page, 'Sale').tap();
  const button = mapSection(page).locator('[data-see-list]');
  // First on their way, which does not keep the list from being opened.
  await expect(button).toHaveText('Loading listings for sale…See the list');
  await expect(button).toHaveText(
    'Listings for sale not loadedNo connection to the server. Check the internet connection and try again.Retry',
  );
  // Every word of it in sight, also on a narrow phone.
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const cut = await button.evaluate(
      (element) =>
        [element, ...element.querySelectorAll('span')].filter(
          (item) => item.scrollWidth > item.clientWidth || item.scrollHeight > item.clientHeight,
        ).length,
    );
    expect(cut).toBe(0);
  }
  // The filters can be opened meanwhile: they have no count to say.
  await filtersButton(page).tap();
  await sheet(page).getByRole('button', { name: 'Show listings', exact: true }).tap();
  await expect(sheet(page)).toBeHidden();

  await button.tap();
  await expect(button).toHaveText('599 homes for sale of 600 active listingsSee the list');
});

test('the card of a sale says its price per m² whole on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openApp(page, '/?op=sale');
  await jumpTo(page, [-70.613914, -33.42271], 17); // SALE100021, the longest figures
  await tapMarker(page, '-33.422710,-70.613914');
  for (const text of ['5 bd · 4 ba · 900 m²', 'UF 122,2/m²', '$4.561.419.500']) {
    const line = card(page).getByText(text, { exact: true });
    await expect(line).toBeVisible();
    // Whole, and inside the padding of the card (10 px).
    const room = await line.evaluate((item) => {
      const button = item.closest('[data-map-card]');
      return (button?.getBoundingClientRect().right ?? 0) - item.getBoundingClientRect().right;
    });
    expect(room).toBeGreaterThanOrEqual(10);
  }
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 });
});

test('the card of a marker goes with the change of mode, also where the other mode has a listing', async ({
  page,
}) => {
  // MOCK000061 and SALE100023 are at the same place. Both modes in memory: nothing is waited for.
  await openApp(page);
  await mode(page, 'Sale').tap();
  await whenIdle(page);
  await jumpTo(page, SINGLE, 17);
  await tapMarker(page, SINGLE_KEY);
  await expect(card(page)).toContainText('for sale');

  await mode(page, 'Rent').tap();
  await expect(mapRegion(page)).toContainText(ALL);
  await expect(card(page)).toHaveCount(0);
  // The markers of the other mode are drawn a moment after the count says it.
  await whenIdle(page);
  await tapMarker(page, SINGLE_KEY);
  await expect(card(page)).toContainText('$1.113.000');

  // Back does it too, which is no press of the choice.
  await page.goBack();
  await expect(mapRegion(page)).toContainText('599 homes for sale of 600 active listings');
  await expect(card(page)).toHaveCount(0);
  await expect.poll(() => highlighted(page)).toEqual([]);
});

test('an empty mode says so in the list of the phone', async ({ page }) => {
  const errors = collectErrors(page);
  await page.addInitScript(() =>
    sessionStorage.setItem('pi:mock-empty-kinds', '["sale-apartment","sale-house"]'),
  );
  await openApp(page, '/?op=sale');
  const toList = mapRegion(page).getByRole('button', { name: 'See the list' });
  await expect(toList).toContainText('0 homes for sale');
  await toList.tap();
  await expect(sidePanel(page)).toContainText('There are no listings for sale yet.');
  await expect(rows(page)).toHaveCount(0);
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 });
  expect(errors).toEqual([]);
});

test('the analysis is a view of the phone, with the count and the filters over it', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page);
  const analysis = page.getByRole('region', { name: 'Analysis', exact: true });
  await view(page, 'Analysis').tap();
  await expect(page).toHaveURL(/\?tab=analysis$/);
  await expect(view(page, 'Analysis')).toBeChecked();
  await expect(analysis).toContainText('median $1.698.000');
  await expect(rows(page)).toHaveCount(0);
  // One heading of the results, as on the list.
  await expect(page.locator('[data-results-count]')).toHaveText(ALL);
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 });

  await filtersButton(page).tap();
  await choice(page, '2 bedrooms').tap();
  await sheet(page).getByRole('button', { name: 'Show 404 listings' }).tap();
  await expect(page.locator('[data-results-count]')).toContainText('404 homes for rent');
  await expect(analysis).toBeVisible();

  // Each view is a step of the history, and the list is a view of its own.
  await view(page, 'List').tap();
  await expect.poll(() => query(page)).toEqual({ v: 'table', beds: '2' });
  await expect(rows(page)).toHaveCount(100);
  await expect(analysis).toHaveCount(0);
  await page.goBack();
  await expect(analysis).toBeVisible();
  await view(page, 'Map').tap();
  await expect(page).toHaveURL(/\?beds=2$/);
  await expect(mapRegion(page)).toBeVisible();
  // The button under the map leads to the list, not to the analysis.
  await mapRegion(page).getByRole('button', { name: 'See the list' }).tap();
  await expect(rows(page)).toHaveCount(100);

  // With nothing to analyse it says so, and gives the way out.
  await page.goto('/?tab=analysis&q=nothing');
  await whenIdle(page);
  await expect(page.locator('[data-results-count]')).toContainText('0 homes for rent');
  await sidePanel(page).getByRole('button', { name: 'Clear filters' }).tap();
  await expect(analysis).toBeVisible();
  await expect(page.locator('[data-results-count]')).toBeFocused();
  expect(errors).toEqual([]);
});

const tray = (page: Page) => page.getByRole('region', { name: 'Comparison', exact: true });
const comparison = (page: Page) =>
  page.getByRole('dialog', { name: /^Comparison of \d listings?$/ });

test('listings are picked in their panel, and compared side by side on the screen', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page, '/?v=table');
  const [first = '', second = ''] = await rowIds(page);
  await rows(page).first().tap();
  const compare = details(page).getByRole('button', { name: 'Compare' });
  await compare.tap();
  await expect(tray(page)).toContainText('Pick another listing to compare');

  // The bar stays in sight, and what is open ends above it.
  const ends = async () => {
    const [panel, bar] = [await details(page).boundingBox(), await tray(page).boundingBox()];
    return [panel && panel.y + panel.height, bar?.y, bar && bar.y + bar.height];
  };
  expect(await ends()).toEqual([788, 788, 844]);
  await expect(inertAround(tray(page))).toHaveCount(0);
  await details(page).getByRole('button', { name: 'Next listing' }).tap();
  await compare.tap();

  // The letter is on the rows too, with words for a screen reader.
  await details(page).getByRole('button', { name: 'Close' }).tap();
  await expect(rows(page).first()).toHaveText(/^Ain the comparison/);
  await expect(rows(page).nth(1)).toHaveText(/^Bin the comparison/);
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 });

  await tray(page).getByRole('button', { name: 'Compare', exact: true }).tap();
  await expect(page).toHaveURL(new RegExp(`\\?v=table&cmp=${first},${second}$`));
  await expect.poll(() => coversScreen(page, comparison(page))).toBe(true);
  // Both fit, and the name of a row is over its values.
  const table = comparison(page).getByRole('table');
  expect(await table.locator('..').evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
  const price = table.getByRole('rowheader', { name: 'Price per month' });
  const figure = table.getByText('$1.377.024');
  const [name, value] = [await price.boundingBox(), await figure.boundingBox()];
  expect(value?.y).toBeGreaterThanOrEqual((name?.y ?? 0) + (name?.height ?? 0));
  expect(value?.x).toBe(16);

  // To one of them, and back to the list.
  await comparison(page).getByRole('button', { name: 'Details' }).nth(1).tap();
  await expect(comparison(page)).toHaveCount(0);
  await expect(details(page)).toContainText(second);
  await expect(details(page)).toBeFocused();
  await details(page).getByRole('button', { name: 'Close' }).tap();
  await expect(rows(page).nth(1)).toBeFocused();

  // Clear takes the bar away.
  await tray(page).getByRole('button', { name: 'Clear the comparison' }).tap();
  await expect(tray(page)).toHaveCount(0);
  await expect(rows(page).first()).not.toContainText('in the comparison');
  expect(errors).toEqual([]);
});

test('the comparison shows its listings on the map of the phone, whatever was open', async ({
  page,
}) => {
  await openApp(page, '/?v=table&id=MOCK000118&cmp=MOCK000118,MOCK000216,MOCK000230');
  await expect(comparison(page)).toHaveAccessibleName('Comparison of 3 listings');
  // Three are wider than the screen: the name of a row stays as they scroll sideways.
  const box = comparison(page).getByRole('table').locator('..');
  const name = comparison(page).getByText('Bathrooms', { exact: true });
  await box.evaluate((element) => element.scrollTo(9999, 0));
  await expect.poll(() => box.evaluate((element) => element.scrollLeft)).toBeGreaterThan(50);
  expect((await name.boundingBox())?.x).toBe(0);

  await comparison(page).getByRole('button', { name: 'Show on the map' }).tap();
  await expect(comparison(page)).toHaveCount(0);
  await expect(mapRegion(page)).toBeVisible();
  await expect(details(page)).toHaveCount(0);
  await expect.poll(() => query(page)).toEqual({});
  await expect(tray(page).getByRole('button', { name: 'Compare', exact: true })).toBeFocused();
  await whenIdle(page);
  const inSight = await page.evaluate(async () => {
    const { map } = (window as unknown as TestWindow).__test;
    const { features } = await map.getSource('compare').getData();
    const { clientWidth, clientHeight } = map.getContainer();
    return features.map(({ properties, geometry }) => {
      const { x, y } = map.project(geometry.coordinates);
      return `${properties.letters} ${x > 0 && y > 0 && x < clientWidth && y < clientHeight}`;
    });
  });
  expect(inSight).toEqual(['A true', 'B true', 'C true']);
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 });
});

test('a narrow phone has room for every part of the page', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openApp(page);
  for (const url of [
    '/',
    '/?op=sale',
    '/?v=table',
    '/?v=table&tab=analysis',
    '/?op=sale&v=table&tab=analysis',
    '/?v=table&id=MOCK000149',
    '/?cmp=MOCK000118,MOCK000216,MOCK000230,MOCK000195',
  ]) {
    await page.goto(url);
    await whenIdle(page);
    expect(await pageOverflow(page), url).toEqual({ down: 0, sideways: 0 });
  }
});

test('a price cut is a filter, a tag and a history on the phone too', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page, '/?v=table');
  await filtersButton(page).tap();
  await sheet(page)
    .getByRole('button', { name: /^10 %\+ price cut 1 listing$/ })
    .tap();
  await sheet(page).getByRole('button', { name: 'Show 1 listing' }).tap();
  await expect(sheet(page)).toHaveCount(0);
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('Price cut 10 %');

  await rows(page).first().tap();
  const history = details(page).getByRole('list', { name: 'Price history' });
  await expect(history.getByRole('listitem')).toHaveCount(3);
  await history.scrollIntoViewIfNeeded();
  await expect(details(page).locator('[data-price-line]')).toBeVisible();
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 });
  expect(errors).toEqual([]);
});
