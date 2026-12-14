import {
  collectErrors,
  expect,
  highlighted,
  jumpTo,
  markerPoint,
  openApp,
  rowIds,
  rows,
  sidePanel,
  type TestWindow,
  test,
  whenIdle,
} from './helpers.ts';

const SINGLE: [number, number] = [-70.564239, -33.404826];
const SINGLE_KEY = '-33.404826,-70.564239'; // MOCK000061
const BUILDING: [number, number] = [-70.614559, -33.425876];
const BUILDING_KEY = '-33.425876,-70.614559'; // 18 listings
// Where the rows of those listings are in the results, newest first: MOCK000061 is the 274th
// and MOCK000004, one of the building, the 478th.
const PAGE_OF_BUILDING = '/?p=5';

function view(page: Parameters<typeof openApp>[0]) {
  return page.evaluate(() => {
    const { map } = (window as unknown as TestWindow).__test;
    const { lng, lat } = map.getCenter();
    return { lng, lat, zoom: map.getZoom() };
  });
}

test('a marker opens its listing in the panel, with its details', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await jumpTo(page, SINGLE, 17);

  const marker = await markerPoint(page, SINGLE_KEY);
  await page.mouse.click(marker.x, marker.y);
  await expect(page).toHaveURL(/\?id=MOCK000061$/);

  const panel = sidePanel(page);
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText(
    '1 bedroom apartment in Las Condes',
  );
  // The price is the rent plus the common expenses, with the two parts under it.
  await expect(panel).toContainText('$1.113.000 per month');
  await expect(panel).toContainText('Rent $940.000 + common expenses $173.000');
  await expect(panel).toContainText('274 of 1.177');
  await expect(panel.getByRole('img', { name: /^Cover picture of/ })).toBeVisible();
  const link = panel.getByRole('link', { name: 'Open on Portal Inmobiliario' });
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await expect.poll(() => highlighted(page)).toEqual([`selected:${SINGLE_KEY}`]);

  // The results are still there under the panel.
  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(rows(page)).toHaveCount(100);
  await expect.poll(() => highlighted(page)).not.toContain(`selected:${SINGLE_KEY}`);
  expect(errors).toEqual([]);
});

test('a listing published in UF shows the rate behind its price in pesos', async ({ page }) => {
  await openApp(page, '/?id=MOCK000001');

  // UF 31,00 are $1.285.491 at that rate; the common expenses, $114.000, come on top.
  const panel = sidePanel(page);
  await expect(panel).toContainText('$1.399.491 per month');
  await expect(panel).toContainText('Rent $1.285.491 + common expenses $114.000');
  await expect(panel).toContainText('Published at UF 31,00 \u00b7 UF of 04-12-2026: $41.467,45');
});

test('a building opens its list, a row opens the listing, and Back returns to the list', async ({
  page,
}) => {
  await openApp(page);
  await jumpTo(page, BUILDING, 17);

  const marker = await markerPoint(page, BUILDING_KEY);
  await page.mouse.click(marker.x, marker.y);
  await expect(page).toHaveURL(new RegExp(`\\?loc=${BUILDING_KEY}$`));
  const panel = sidePanel(page);
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText('18 listings at this location');
  await expect(rows(page)).toHaveCount(18);
  // Cheapest first, by the rent plus the common expenses. The first states none. The fourth
  // asks a higher rent than the fifth, and less with the common expenses.
  await expect(rows(page).first()).toContainText('$730.000 rent only');
  await expect(rows(page).nth(3)).toContainText('$1.294.000 $1.160.000 + $134.000');
  await expect(rows(page).nth(4)).toContainText('$1.307.000 $1.140.000 + $167.000');

  await rows(page).nth(1).click();
  await expect(page).toHaveURL(new RegExp(`\\?loc=${BUILDING_KEY}&id=MOCK\\d+$`));
  await expect(panel).toContainText('2 of 18');
  await panel.getByRole('button', { name: 'Next listing' }).click();
  await expect(panel).toContainText('3 of 18');
  // The building stays marked while its listings are open.
  await expect.poll(() => highlighted(page)).toContain(`selected:${BUILDING_KEY}`);

  await panel.getByRole('button', { name: '18 at this location' }).click();
  await expect(page).toHaveURL(new RegExp(`\\?loc=${BUILDING_KEY}$`));
  await expect(rows(page)).toHaveCount(18);

  // Esc from a listing goes back to the building; Esc again closes the panel.
  await rows(page).first().click();
  await page.keyboard.press('Escape');
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText('18 listings at this location');
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/$/);
  await expect(rows(page)).toHaveCount(100);
});

test('a listing in a building links to the other listings there', async ({ page }) => {
  await openApp(page, '/?id=MOCK000004');
  // A listing opened from a link is marked on the map from the start.
  await expect.poll(() => highlighted(page)).toEqual([`selected:${BUILDING_KEY}`]);

  await sidePanel(page).getByRole('button', { name: '18 listings at this location' }).click();
  await expect(page).toHaveURL(new RegExp(`\\?loc=${BUILDING_KEY}$`));
  await expect(rows(page)).toHaveCount(18);
});

test('Back closes the panel in one step after several Next clicks', async ({ page }) => {
  await openApp(page);

  const ids = await rowIds(page);
  await rows(page).first().click();
  await expect(page).toHaveURL(new RegExp(`\\?id=${ids[0]}$`));
  const next = sidePanel(page).getByRole('button', { name: 'Next listing' });
  await next.click();
  await next.click();
  await next.click();
  await expect(page).toHaveURL(new RegExp(`\\?id=${ids[3]}$`));
  await expect(sidePanel(page)).toContainText('4 of 1.177');
  await expect(sidePanel(page).getByRole('button', { name: 'Previous listing' })).toBeEnabled();

  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(rows(page)).toHaveCount(100);
});

test('the keyboard keeps its place between a building and its listings', async ({ page }) => {
  await openApp(page, `/?loc=${BUILDING_KEY}`);
  const panel = sidePanel(page);

  await rows(page).nth(16).focus();
  await page.keyboard.press('Enter');
  await expect(panel.getByRole('region', { name: 'Listing details' })).toBeFocused();
  await expect(panel).toContainText('17 of 18');

  // The button pressed on the last listing can no longer be used, and still has the focus.
  const next = panel.getByRole('button', { name: 'Next listing' });
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(panel).toContainText('18 of 18');
  await expect(next).toBeDisabled();
  await expect(next).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(panel).toContainText('18 of 18');

  // Esc goes back to the building, on the row of the listing that was open.
  await page.keyboard.press('Escape');
  await expect(rows(page)).toHaveCount(18);
  await expect(rows(page).nth(17)).toBeFocused();
});

test('closing a listing of another page returns the keyboard to the row it started from', async ({
  page,
}) => {
  await openApp(page);
  const panel = sidePanel(page);

  await rows(page).last().focus();
  await page.keyboard.press('Enter');
  await expect(panel).toContainText('100 of 1.177');
  await panel.getByRole('button', { name: 'Next listing' }).click();
  await expect(panel).toContainText('101 of 1.177');

  await page.keyboard.press('Escape');
  await expect(rows(page)).toHaveCount(100);
  await expect(rows(page).last()).toBeFocused();
});

test('selecting pans the map only when the marker is out of view, and never zooms', async ({
  page,
}) => {
  await openApp(page, PAGE_OF_BUILDING);
  await jumpTo(page, BUILDING, 16);
  const before = await view(page);

  // In view: the map stays put.
  await sidePanel(page).locator('[data-row="MOCK000004"]').click();
  await expect.poll(() => highlighted(page)).toEqual([`selected:${BUILDING_KEY}`]);
  await whenIdle(page);
  expect(await view(page)).toEqual(before);
  await page.keyboard.press('Escape');

  // Out of view (its row is two pages back): the map brings the marker to its centre at the
  // same zoom.
  const previous = page
    .getByRole('navigation', { name: 'Pages' })
    .getByRole('button', { name: 'Previous' });
  await previous.click();
  await previous.click();
  await sidePanel(page).locator('[data-row="MOCK000061"]').click();
  await expect
    .poll(async () => {
      const { lng, lat } = await view(page);
      return Math.abs(lng - SINGLE[0]) + Math.abs(lat - SINGLE[1]);
    })
    .toBeLessThan(0.0001);
  expect((await view(page)).zoom).toBe(before.zoom);
});

test('a listing that is not active says so', async ({ page }) => {
  await openApp(page, '/?id=NOPE');

  const panel = sidePanel(page);
  await expect(panel).toContainText('Listing NOPE is not among the active listings for rent.');
  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(rows(page)).toHaveCount(100);
});
