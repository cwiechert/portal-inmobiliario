import {
  collectErrors,
  expect,
  highlighted,
  jumpTo,
  markerPoint,
  openApp,
  pictureId,
  rowIds,
  rows,
  sidePanel,
  type TestWindow,
  test,
} from './helpers.ts';

// A finger does not hover: the phone project does not run this file (playwright.config.ts).

const SINGLE: [number, number] = [-70.564239, -33.404826];
const SINGLE_KEY = '-33.404826,-70.564239'; // MOCK000061
const BUILDING: [number, number] = [-70.614559, -33.425876];
const BUILDING_KEY = '-33.425876,-70.614559'; // 18 listings; MOCK000004 is one of them
// The pages of the results (newest first) that hold the rows of MOCK000061 and of MOCK000004.
const PAGE_OF_SINGLE = '/?p=3';
const PAGE_OF_BUILDING = '/?p=5';

function center(page: Parameters<typeof openApp>[0]) {
  return page.evaluate(() => {
    const { lng, lat } = (window as unknown as TestWindow).__test.map.getCenter();
    return [lng, lat];
  });
}

test('hovering a marker shows the listing and marks its row; leaving the map removes both', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page, PAGE_OF_SINGLE);
  await jumpTo(page, SINGLE, 17);

  const popup = page.locator('.listing-popup');
  const row = sidePanel(page).locator('[data-row="MOCK000061"]');
  await expect(popup).toHaveCount(0);

  const marker = await markerPoint(page, SINGLE_KEY);
  await page.mouse.move(marker.x, marker.y);
  // The price is the rent plus the common expenses; the two parts are on a line of their own.
  await expect(popup).toContainText('$1.113.000');
  await expect(popup.getByText('$940.000 + $173.000', { exact: true })).toHaveCSS(
    'display',
    'block',
  );
  await expect(popup).toContainText('1 bd \u00b7 2 ba \u00b7 46 m\u00b2 \u00b7 $24.196/m\u00b2');
  await expect(popup.locator('img')).toBeVisible();
  expect(await pictureId(popup.locator('img'))).toBe('000061-MLC00000000061_122026');
  await expect(row).toHaveAttribute('data-hovered', 'true');
  await expect.poll(() => highlighted(page)).toEqual([`hover:${SINGLE_KEY}`]);

  // An empty part of the map is no hover.
  await page.mouse.move(marker.x + 150, marker.y + 150);
  await expect(popup).toHaveCount(0);
  await expect(row).not.toHaveAttribute('data-hovered');

  // Leaving the map straight from a marker clears it too.
  await page.mouse.move(marker.x, marker.y);
  await expect(popup).toBeVisible();
  const panel = await sidePanel(page).boundingBox();
  await page.mouse.move((panel?.x ?? 0) + 200, 30);
  await expect(popup).toHaveCount(0);
  await expect.poll(() => highlighted(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('the window of a house and of a project say what they are', async ({ page }) => {
  await openApp(page);
  const popup = page.locator('.listing-popup');

  await jumpTo(page, [-70.56399, -33.407817], 17); // MOCK000297
  const house = await markerPoint(page, '-33.407817,-70.563990');
  await page.mouse.move(house.x, house.y);
  await expect(popup).toContainText('$2.616.000');
  await expect(popup.getByText('House', { exact: true })).toBeVisible();

  await page.mouse.move(house.x + 150, house.y + 150);
  await expect(popup).toHaveCount(0);
  await jumpTo(page, [-70.514727, -33.357569], 17); // MOCK000213
  const project = await markerPoint(page, '-33.357569,-70.514727');
  await page.mouse.move(project.x, project.y);
  await expect(popup).toContainText('from $1.676.000');
  await expect(popup.getByText('Project', { exact: true })).toBeVisible();
});

test('hovering a building lists its cheapest listings', async ({ page }) => {
  await openApp(page, PAGE_OF_BUILDING);
  await jumpTo(page, BUILDING, 17);

  const marker = await markerPoint(page, BUILDING_KEY);
  await page.mouse.move(marker.x, marker.y);

  const popup = page.locator('.listing-popup');
  await expect(popup).toContainText('18 listings at this location');
  // From the cheapest to the dearest, common expenses included.
  await expect(popup).toContainText('$730.000 to $2.935.645');
  await expect(popup.getByRole('listitem').first()).toContainText('$730.000');
  await expect(popup.getByRole('listitem').nth(1)).toContainText('$877.414');
  // The third is a project: its price is the lowest of its homes.
  await expect(popup.getByRole('listitem').nth(2)).toContainText('from $1.117.000');
  await expect(popup.getByRole('listitem')).toHaveCount(5);
  await expect(popup).toContainText('+13 more');
  // Every row of the building that is on this page is marked.
  await expect(sidePanel(page).locator('[data-row="MOCK000004"]')).toHaveAttribute(
    'data-hovered',
    'true',
  );
});

test('hovering a row marks its marker and never moves the map', async ({ page }) => {
  await openApp(page, PAGE_OF_BUILDING);
  await jumpTo(page, BUILDING, 15);
  const before = await center(page);

  const popup = page.locator('.listing-popup');
  await sidePanel(page).locator('[data-row="MOCK000004"]').hover();
  await expect.poll(() => highlighted(page)).toEqual([`hover:${BUILDING_KEY}`]);
  // The label is the price alone, the rent (UF 29,00) plus the common expenses: its parts are
  // in the row under the pointer.
  await expect(popup).toHaveText('$1.477.556 \u00b7 1 of 18 here');
  expect(await center(page)).toEqual(before);

  // A row whose marker is off screen (two pages back): no label, and the map stays where it is.
  const previous = page
    .getByRole('navigation', { name: 'Pages' })
    .getByRole('button', { name: 'Previous' });
  await previous.click();
  await previous.click();
  await sidePanel(page).locator('[data-row="MOCK000061"]').hover();
  await expect(popup).toHaveCount(0);
  await expect(sidePanel(page).locator('[data-row="MOCK000061"]')).toHaveAttribute(
    'data-hovered',
    'true',
  );
  expect(await center(page)).toEqual(before);

  await page.mouse.move(300, 300);
  await expect(sidePanel(page).locator('[data-hovered]')).toHaveCount(0);
});

test('the pointer going from one row straight to the next marks the next row', async ({ page }) => {
  await openApp(page);

  const first = rows(page).nth(0);
  const second = rows(page).nth(1);
  await first.hover();
  await expect(first).toHaveAttribute('data-hovered', 'true');
  // One report of the mouse, already inside the second row.
  await second.hover();
  await expect(second).toHaveAttribute('data-hovered', 'true');
  await expect(first).not.toHaveAttribute('data-hovered');
});

test('a row is marked on the map from far away too', async ({ page }) => {
  await openApp(page, PAGE_OF_BUILDING);

  // First view: its marker is a dot among a thousand, and prices are not drawn. The label with
  // the price is.
  await sidePanel(page).locator('[data-row="MOCK000004"]').hover();
  await expect.poll(() => highlighted(page)).toEqual([`hover:${BUILDING_KEY}`]);
  await expect(page.locator('.listing-popup')).toContainText('$1.477.556');
});

test('scrolling the list under a still pointer does not hover the rows that pass', async ({
  page,
}) => {
  await openApp(page);

  const first = rows(page).first();
  const [firstId] = await rowIds(page);
  const box = await first.boundingBox();
  if (!box) {
    throw new Error('The first row has no box');
  }
  // Whole pixels, so the pretend report below is at exactly the same place.
  const at = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
  await page.mouse.move(at.x, at.y);
  await expect(first).toHaveAttribute('data-hovered', 'true');

  await page.mouse.wheel(0, 400);
  await expect(first).not.toBeInViewport();
  // Long enough for the browser to report the pointer again over the row now under it.
  await page.waitForTimeout(400);
  // Some browsers send that report as a pointer move at the same place: it is no hover either.
  await page.evaluate(({ x, y }) => {
    const move = new PointerEvent('pointermove', {
      bubbles: true,
      clientX: x,
      clientY: y,
      pointerType: 'mouse',
    });
    document.elementFromPoint(x, y)?.dispatchEvent(move);
  }, at);
  await expect(sidePanel(page).locator(`[data-hovered]:not([data-row="${firstId}"])`)).toHaveCount(
    0,
  );
});

test('a row reached with the keyboard stays marked while the list scrolls under the pointer', async ({
  page,
}) => {
  await openApp(page);

  const first = rows(page).first();
  await first.hover();
  await first.focus();
  await page.keyboard.press('End');

  const last = rows(page).last();
  await expect(last).toBeFocused();
  await expect(last).toHaveAttribute('data-hovered', 'true');
  // Long enough for the browser to tell the row that slid away that the pointer left it.
  await page.waitForTimeout(400);
  await expect(last).toHaveAttribute('data-hovered', 'true');
  await expect(sidePanel(page).locator('[data-hovered]')).toHaveCount(1);
});

test('a popup next to the top edge stays inside the map', async ({ page }) => {
  await openApp(page);
  await jumpTo(page, SINGLE, 17);
  // Bring the marker to 15 px below the top edge.
  await page.evaluate(() => {
    const { map } = (window as unknown as TestWindow).__test;
    map.panBy([0, map.getContainer().clientHeight / 2 - 15], { duration: 0 });
  });
  await jumpTo(page, (await center(page)) as [number, number], 17);

  const marker = await markerPoint(page, SINGLE_KEY);
  await page.mouse.move(marker.x, marker.y);
  const popup = page.locator('.listing-popup');
  await expect(popup).toBeVisible();

  const map = await page.getByRole('region', { name: 'Map of listings' }).boundingBox();
  const box = await popup.boundingBox();
  if (!map || !box) {
    throw new Error('The map or the popup has no box');
  }
  expect(marker.y - map.y).toBeLessThan(20);
  expect(box.y).toBeGreaterThanOrEqual(map.y);
  expect(box.x).toBeGreaterThanOrEqual(map.x);
  expect(box.x + box.width).toBeLessThanOrEqual(map.x + map.width);
  expect(box.y + box.height).toBeLessThanOrEqual(map.y + map.height);
});

test('the pretend mouse of the test hook hovers and clicks a marker', async ({ page }) => {
  await openApp(page);
  await jumpTo(page, SINGLE, 17);

  await page.evaluate(
    (key) => (window as unknown as TestWindow).__test.hoverLocation(key),
    SINGLE_KEY,
  );
  await expect(page.locator('.listing-popup')).toContainText('$1.113.000');

  await page.evaluate(
    (key) => (window as unknown as TestWindow).__test.clickLocation(key),
    SINGLE_KEY,
  );
  await expect(page).toHaveURL(/\?id=MOCK000061$/);
});
