import {
  collectErrors,
  count,
  expect,
  highlighted,
  jumpTo,
  markerPoint,
  openApp,
  type Page,
  query,
  returnToTab,
  rowsInSight,
  type TestWindow,
  test,
  whenIdle,
} from './helpers.ts';

// The table view of a computer (`?v=table` from 768 px): the results as a table, the same map
// small at the top of the right column, and what is open under it. Mock mode: 1,177 listings
// without filters, newest first, 100 per page.

const SINGLE_KEY = '-33.404826,-70.564239'; // MOCK000061, the 274th of the results (page 3)
const NEWEST_KEY = '-33.351841,-70.518635'; // MOCK000118, the first of the results

function tableOf(page: Page) {
  return page.getByRole('region', { name: 'Table of listings' });
}

function tableRows(page: Page) {
  return tableOf(page).locator('[data-row]');
}

function header(page: Page, name: string) {
  return tableOf(page).getByRole('columnheader', { name, exact: true });
}

/** The column under the small map: the open listing or building, or a hint. */
function selection(page: Page) {
  return page.getByRole('region', { name: 'Selection', exact: true });
}

function mapRegion(page: Page) {
  return page.getByRole('region', { name: 'Map of listings' });
}

/** How far the page itself can scroll, sideways and down: it never should. */
function pageOverflow(page: Page) {
  return page.evaluate(() => [
    document.documentElement.scrollWidth - document.documentElement.clientWidth,
    document.documentElement.scrollHeight - document.documentElement.clientHeight,
  ]);
}

function view(page: Page) {
  return page.evaluate(() => {
    const { map } = (window as unknown as TestWindow).__test;
    const { lng, lat } = map.getCenter();
    return { lng, lat, zoom: map.getZoom() };
  });
}

/**
 * How far inside the map the marker nearest to an edge is, in pixels: below zero when a
 * location the map holds is out of sight.
 */
function roomAroundMarkers(page: Page) {
  return page.evaluate(async () => {
    const { map } = (window as unknown as TestWindow).__test;
    const { features } = await map.getSource('locations').getData();
    const { clientWidth, clientHeight } = map.getContainer();
    return Math.min(
      ...features.map((feature) => {
        const { x, y } = map.project(feature.geometry.coordinates);
        return Math.min(x, y, clientWidth - x, clientHeight - y);
      }),
    );
  });
}

test('the header swaps the map and the table; the map turns small, shows every listing, and Back makes it big again where it was', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page);
  await jumpTo(page, [-70.58, -33.41], 14);
  const before = await view(page);
  const canvas = await page.evaluateHandle(() =>
    (window as unknown as TestWindow).__test.map.getCanvas(),
  );

  const views = page.getByRole('radiogroup', { name: 'View' });
  await expect(views.getByRole('radio', { name: 'Map' })).toBeChecked();
  await views.getByRole('radio', { name: 'Table' }).click();
  await expect(page).toHaveURL(/\?v=table$/);
  await expect(views.getByRole('radio', { name: 'Table' })).toBeChecked();
  await whenIdle(page);

  // The same listings, order and page as the list, one line each.
  const table = tableOf(page);
  await expect(count(page)).toHaveText('1.177 homes for rent of 1.180 active listings');
  await expect(table.getByText('Listings 1 to 100', { exact: true })).toBeVisible();
  await expect(table.getByRole('navigation', { name: 'Pages' })).toContainText('Page 1 of 12');
  await expect(tableRows(page)).toHaveCount(100);
  const heights = await tableRows(page).evaluateAll((items) =>
    items.map((item) => Math.round(item.getBoundingClientRect().height)),
  );
  expect(new Set(heights)).toEqual(new Set([36]));
  // The first cell holds the two buttons of the marks, which have no text.
  await expect(tableRows(page).first().getByRole('cell')).toHaveText([
    '',
    '$1.377.024 UF 30,00 + $133.000',
    '$21.516',
    '2',
    '3',
    '64 m²',
    'Yes',
    'Today',
    '2 bedroom apartment in Lo BarnecheaNew',
  ]);

  // The map is the one that was big, not a new one: now 420 by 320 at the top right.
  expect(
    await canvas.evaluate(
      (element) =>
        element.isConnected && element === (window as unknown as TestWindow).__test.map.getCanvas(),
    ),
  ).toBe(true);
  const box = await mapRegion(page).boundingBox();
  expect(box && [box.x + box.width, box.width, box.height]).toEqual([1440, 420, 320]);
  // It frames every listing, with 24 px to spare, and has no room for its captions: the
  // controls to draw a zone are gone and the credits are folded behind their button.
  await expect.poll(() => roomAroundMarkers(page)).toBeGreaterThanOrEqual(23.5);
  expect((await view(page)).zoom).toBeLessThan(before.zoom);
  await expect(page.getByRole('button', { name: 'Draw zone' })).toHaveCount(0);
  await expect(page.locator('.maplibregl-ctrl-attrib')).not.toHaveClass(/maplibregl-compact-show/);
  // Under it, nothing is open yet.
  await expect(selection(page)).toContainText('Select a listing to see it here.');
  // The page itself never scrolls.
  expect(await pageOverflow(page)).toEqual([0, 0]);

  // The table view is a step of the history; behind it the big map is as it was left.
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(table).toHaveCount(0);
  await whenIdle(page);
  const after = await view(page);
  expect(after.lng).toBeCloseTo(before.lng, 6);
  expect(after.lat).toBeCloseTo(before.lat, 6);
  expect(after.zoom).toBeCloseTo(before.zoom, 6);
  await expect(page.getByRole('button', { name: 'Draw zone' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a header orders the table, says which way, and returns to the first page', async ({
  page,
}) => {
  await openApp(page, '/?v=table&p=2');
  const table = tableOf(page);
  const first = tableRows(page).first();
  const order = (name: string) => header(page, name).getByRole('button');

  // Newest first until told otherwise: the header of that order is the only one that says so.
  await expect(table.getByText('Listings 101 to 200', { exact: true })).toBeVisible();
  await expect(header(page, 'Listed')).toHaveAttribute('aria-sort', 'descending');
  await expect(table.locator('th[aria-sort]')).toHaveCount(1);

  // A column starts with its usual order: the cheapest first. The page is the first again.
  await order('Price').click();
  await expect.poll(() => query(page)).toEqual({ v: 'table', sort: 'total_clp.asc' });
  await expect(header(page, 'Price')).toHaveAttribute('aria-sort', 'ascending');
  await expect(table.locator('th[aria-sort]')).toHaveCount(1);
  await expect(first).toHaveAttribute('data-row', 'MOCK000373');
  await expect(first).toContainText('$358.740');
  await expect(table.getByText('Listings 1 to 100', { exact: true })).toBeVisible();

  // The same header again turns the order round.
  await order('Price').click();
  await expect.poll(() => query(page)).toEqual({ v: 'table', sort: 'total_clp.desc' });
  await expect(header(page, 'Price')).toHaveAttribute('aria-sort', 'descending');
  await expect(first).toHaveAttribute('data-row', 'MOCK000560');
  await expect(first).toContainText('$5.307.834');

  // The largest first, the cheapest per m² first.
  await order('Area').click();
  await expect.poll(() => query(page)).toEqual({ v: 'table', sort: 'area_m2.desc' });
  await expect(header(page, 'Area')).toHaveAttribute('aria-sort', 'descending');
  await expect(first).toHaveAttribute('data-row', 'MOCK000560');
  await order('Price per m²').click();
  await expect.poll(() => query(page)).toEqual({ v: 'table', sort: 'total_clp_per_m2.asc' });
  await expect(header(page, 'Price per m²')).toHaveAttribute('aria-sort', 'ascending');
  await expect(first).toHaveAttribute('data-row', 'MOCK000451');

  // Newest first is the order of an address without one.
  await order('Listed').click();
  await expect.poll(() => query(page)).toEqual({ v: 'table' });
  await expect(first).toHaveAttribute('data-row', 'MOCK000118');
  await order('Listed').click();
  await expect.poll(() => query(page)).toEqual({ v: 'table', sort: 'listed_date.asc' });
  await expect(header(page, 'Listed')).toHaveAttribute('aria-sort', 'ascending');
  await expect(first).toHaveAttribute('data-row', 'MOCK000903');

  // The other columns give no order.
  for (const name of ['Beds', 'Baths', 'Furnished', 'Title']) {
    await expect(header(page, name)).toBeVisible();
    await expect(order(name)).toHaveCount(0);
  }

  // The order is the list's too.
  await page.getByRole('radiogroup', { name: 'View' }).getByRole('radio', { name: 'Map' }).click();
  await expect(page.getByRole('combobox', { name: 'Order' })).toContainText('Oldest first');
});

test('the keyboard walks the rows, opens a listing under the small map and comes back to its row', async ({
  page,
}) => {
  await openApp(page, '/?v=table');

  const list = tableRows(page);
  await list.first().focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(list.nth(2)).toBeFocused();
  await page.keyboard.press('End');
  await expect(list.nth(99)).toBeFocused();
  await page.keyboard.press('Home');
  await expect(list.first()).toBeFocused();
  await page.keyboard.press('ArrowUp'); // nowhere to go
  await expect(list.first()).toBeFocused();

  // Enter opens the row; the table stays, and its row is the chosen one.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\?v=table&id=MOCK000195$/);
  const panel = selection(page);
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText(
    '1 bedroom house in Lo Barnechea',
  );
  await expect(panel).toContainText('$1.279.000 per month');
  await expect(panel).toContainText('2 of 1.177');
  await expect(list).toHaveCount(100);
  await expect(list.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(tableOf(page).locator('[aria-selected="true"]')).toHaveCount(1);

  // Esc closes it and the keyboard is back on the row it came from.
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\?v=table$/);
  await expect(list.nth(1)).toBeFocused();
  await expect(tableOf(page).locator('[aria-selected="true"]')).toHaveCount(0);
  await expect(panel).toContainText('Select a listing to see it here.');

  // Space opens a row as well, and does not scroll the table.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await expect(page).toHaveURL(/\?v=table&id=MOCK000216$/);
  await expect(list.nth(2)).toHaveAttribute('aria-selected', 'true');
});

test('a row under the pointer marks its place on the small map, and opening it does not move the map', async ({
  page,
}) => {
  await openApp(page, '/?v=table&p=3');
  const row = tableOf(page).locator('[data-row="MOCK000061"]');
  const before = await view(page);

  await row.hover();
  await expect(row).toHaveAttribute('data-hovered', 'true');
  await expect.poll(() => highlighted(page)).toEqual([`hover:${SINGLE_KEY}`]);
  // The marker gets the price alone: the row already says the rest.
  await expect(page.locator('.listing-popup')).toHaveText('$1.113.000');

  await row.click();
  await expect(page).toHaveURL(/\?v=table&p=3&id=MOCK000061$/);
  await expect(row).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => highlighted(page)).toEqual([`selected:${SINGLE_KEY}`]);
  await expect(selection(page)).toContainText('274 of 1.177');
  await whenIdle(page);
  expect(await view(page)).toEqual(before);
});

test('a listing opened from somewhere else brings the table to its page', async ({ page }) => {
  // An address with a listing of the third page.
  await openApp(page, '/?v=table&id=MOCK000061');
  await expect.poll(() => query(page)).toEqual({ v: 'table', id: 'MOCK000061', p: '3' });
  const row = tableOf(page).locator('[data-row="MOCK000061"]');
  await expect(row).toHaveAttribute('aria-selected', 'true');
  await expect(row).toBeInViewport({ ratio: 1 });
  await expect(tableOf(page).getByText('Listings 201 to 300', { exact: true })).toBeVisible();

  // The pages still turn while it is open, and it stays open.
  const pager = tableOf(page).getByRole('navigation', { name: 'Pages' });
  const panel = selection(page);
  await pager.getByRole('button', { name: 'Previous' }).click();
  await expect.poll(() => query(page).p).toBe('2');
  await expect(tableOf(page).locator('[aria-selected="true"]')).toHaveCount(0);
  await expect(panel).toContainText('274 of 1.177');

  // Next of the panel goes on in the order of the table, and the table follows.
  await panel.getByRole('button', { name: 'Next listing' }).click();
  await expect(panel).toContainText('275 of 1.177');
  await expect.poll(() => query(page).p).toBe('3');
  await expect(tableOf(page).locator('[aria-selected="true"]')).toBeInViewport({ ratio: 1 });

  // Closed with its row on another page, the focus goes to the count of the table.
  await pager.getByRole('button', { name: 'Next' }).click();
  await expect.poll(() => query(page).p).toBe('4');
  await page.keyboard.press('Escape');
  await expect.poll(() => query(page)).toEqual({ v: 'table', p: '4' });
  await expect(count(page)).toBeFocused();
});

test('the small map follows the filters, and a marker on it opens its listing under it', async ({
  page,
}) => {
  // A window with room for the column of the filters next to the table.
  await page.setViewportSize({ width: 1680, height: 900 });
  await openApp(page, '/?v=table');
  const whole = await view(page);
  const search = page.getByRole('searchbox');

  // One listing left: the map goes to it, no closer than single buildings.
  await search.fill('MOCK000118');
  await expect(tableRows(page)).toHaveCount(1);
  await expect.poll(async () => (await view(page)).zoom).toBeCloseTo(15, 6);
  await whenIdle(page);

  // Its marker shows the short popup, without a picture, inside the small map.
  const marker = await markerPoint(page, NEWEST_KEY);
  await page.mouse.move(marker.x, marker.y);
  const popup = page.locator('.listing-popup');
  await expect(popup).toContainText('$1.377.024');
  await expect(popup).toContainText('2 bd · 3 ba · 64 m²');
  await expect(popup.locator('img')).toHaveCount(0);
  await expect(tableRows(page).first()).toHaveAttribute('data-hovered', 'true');
  const [mapBox, popupBox] = [await mapRegion(page).boundingBox(), await popup.boundingBox()];
  if (!mapBox || !popupBox) {
    throw new Error('The map or its popup has no box');
  }
  expect(popupBox.x).toBeGreaterThanOrEqual(mapBox.x);
  expect(popupBox.y).toBeGreaterThanOrEqual(mapBox.y);
  expect(popupBox.x + popupBox.width).toBeLessThanOrEqual(mapBox.x + mapBox.width);
  expect(popupBox.y + popupBox.height).toBeLessThanOrEqual(mapBox.y + mapBox.height);

  await page.mouse.click(marker.x, marker.y);
  await expect.poll(() => query(page)).toEqual({ v: 'table', q: 'MOCK000118', id: 'MOCK000118' });
  await expect(selection(page).getByRole('heading', { level: 2 })).toHaveText(
    '2 bedroom apartment in Lo Barnechea',
  );
  await expect(tableRows(page).first()).toHaveAttribute('aria-selected', 'true');

  // Nothing matches: the table says so, and the map stays where it is.
  await search.fill('zzzz');
  await expect(tableOf(page).getByText('No listing matches these filters.')).toBeVisible();
  await expect(tableRows(page)).toHaveCount(0);
  await page.waitForTimeout(400); // longer than the pause before the map follows
  expect((await view(page)).zoom).toBeCloseTo(15, 6);

  // Without the text, every listing is in sight again.
  await tableOf(page).getByRole('button', { name: 'Clear filters' }).click();
  await expect(tableRows(page)).toHaveCount(100);
  await expect.poll(async () => (await view(page)).zoom).toBeCloseTo(whole.zoom, 6);
  await expect.poll(() => roomAroundMarkers(page)).toBeGreaterThanOrEqual(23.5);
  // "Clear filters" went away with the message: the keyboard is on the first row.
  await expect(tableRows(page).first()).toBeFocused();
});

/** How far the page and the table's own box can scroll sideways. */
function sidewaysOf(page: Page) {
  return page.evaluate(() => {
    const box = document.querySelector('[data-table] [data-rows]');
    return [
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
      box ? box.scrollWidth - box.clientWidth : -1,
    ];
  });
}

test('the title column carries the tags, which fit from the width it shows at', async ({
  page,
}) => {
  await openApp(page, '/?v=table');
  const tag = (id: string, text: string) =>
    tableOf(page).locator(`tr[data-row="${id}"]`).getByText(text, { exact: true });
  await expect(tag('MOCK000195', 'House')).toBeVisible();
  await page.goto('/?v=table&p=2');
  await whenIdle(page);
  await expect(tag('MOCK000213', 'Project')).toBeVisible();
  await expect(tag('MOCK000213', 'New')).toBeVisible();

  // At 1280 px the column is at its narrowest. New leaves it: the Listed column says it.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(header(page, 'Title')).toBeVisible();
  await expect(tag('MOCK000213', 'Project')).toBeVisible();
  await expect(tag('MOCK000213', 'New')).toBeHidden();
  expect(await sidewaysOf(page)).toEqual([0, 0]);
  // The widest prices next to the oldest dates, and the tag of what is listed no more.
  for (const address of ['/?v=table&sort=total_clp.desc&p=8', '/?v=table&mine=fav']) {
    await page.goto(address);
    await whenIdle(page);
    await expect(tableRows(page).first()).toBeVisible();
    expect(await sidewaysOf(page)).toEqual([0, 0]);
  }
});

test('below 1280 px the title column goes; narrower still, the table scrolls sideways in its box', async ({
  page,
}) => {
  // With the column of the marks the first page needs 709 px: the 680 at 1100 px were not enough.
  await page.setViewportSize({ width: 1150, height: 800 });
  await openApp(page, '/?v=table');
  await expect(header(page, 'Listed')).toBeVisible();
  await expect(header(page, 'Title')).toBeHidden();
  await expect(tableRows(page).first().getByRole('cell')).toHaveCount(8);
  expect(await sidewaysOf(page)).toEqual([0, 0]);

  // The line over the table has no room to say what the colours are; a wider window does.
  const legend = tableOf(page).getByText('Price per m²: low');
  await expect(legend).toHaveCount(1);
  await expect(legend).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(legend).toBeVisible();
  await page.setViewportSize({ width: 1150, height: 800 });

  // Nor with a rent of three figures in UF whose common expenses were not read. It stays on
  // one line, the height of any row. (A page with a project needs a window some 20 px wider.)
  await page.goto('/?v=table&sort=total_clp.desc');
  await whenIdle(page);
  const dearest = tableRows(page).first();
  await expect(dearest).toContainText('$5.307.834 UF 128,00 · fees unread');
  expect(await sidewaysOf(page)).toEqual([0, 0]);
  const heights = await tableRows(page).evaluateAll((items) =>
    items.map((item) => Math.round(item.getBoundingClientRect().height)),
  );
  expect(new Set(heights).size).toBe(1);

  await page.setViewportSize({ width: 800, height: 700 });
  await whenIdle(page);
  const [ofThePage, tableOverflow] = await sidewaysOf(page);
  expect(ofThePage).toBe(0);
  expect(tableOverflow).toBeGreaterThan(0);
  // The map keeps its 420 px.
  const box = await mapRegion(page).boundingBox();
  expect(box?.width).toBe(420);
});

test('a mark on a row leaves the small map and the rows of the table where they are', async ({
  page,
}) => {
  await openApp(page, '/?v=table');
  // The reader looks closer at one part of the map, and further down the table.
  await jumpTo(page, [-70.58, -33.41], 16);
  const before = await view(page);
  const box = tableOf(page).locator('[data-rows]');
  const top = () => box.evaluate((element) => element.scrollTop);
  await box.evaluate((element) => element.scrollTo({ top: 1500 }));
  const id = (await rowsInSight(box))[3];
  const row = tableOf(page).locator(`tr[data-row="${id}"]`);
  const favourite = row.getByRole('button', { name: 'Favourite' });

  await row.hover();
  const place = await top();
  expect(place).toBeGreaterThan(1000);
  await favourite.click();
  await expect(favourite).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(400); // longer than the pause before the map follows the filters
  await whenIdle(page);
  expect(await view(page)).toEqual(before);
  expect(await top()).toBe(place);

  // Nor does a return to the tab, which reads the marks again.
  await returnToTab(page);
  await page.waitForTimeout(400);
  expect(await view(page)).toEqual(before);
  expect(await top()).toBe(place);
});

test('with a listing open the page itself still does not scroll, in either view', async ({
  page,
}) => {
  await openApp(page, '/?id=MOCK000118');
  await expect(page.getByRole('region', { name: 'Listing details' })).toBeVisible();
  expect(await pageOverflow(page)).toEqual([0, 0]);

  await page.goto('/?v=table&id=MOCK000118');
  await whenIdle(page);
  await expect(selection(page).getByRole('heading', { level: 2 })).toBeVisible();
  expect(await pageOverflow(page)).toEqual([0, 0]);
});

test('in a window too low for the small map at its height, it shares the column in two halves', async ({
  page,
}) => {
  await page.setViewportSize({ width: 915, height: 600 });
  await openApp(page, '/?v=table&id=MOCK000118');
  expect(await pageOverflow(page)).toEqual([0, 0]);
  const [map, open] = [await mapRegion(page).boundingBox(), await selection(page).boundingBox()];
  if (!map || !open) {
    throw new Error('The map or the selection has no box');
  }
  expect(map.height).toBeLessThan(320);
  expect(Math.abs(open.height - map.height)).toBeLessThanOrEqual(1);
  expect(open.y + open.height).toBeLessThanOrEqual(600);
  await expect(selection(page).getByRole('button', { name: 'Favourite' })).toBeInViewport({
    ratio: 1,
  });
});

test('in a low window what is open takes the whole column, and the small map is as it was once that closes', async ({
  page,
}) => {
  // Phones on their side: wide enough for the table view, too low for a map and a listing
  // under it. The second has a filter set, whose line takes some of the height.
  const map = page.locator('section[aria-label="Map of listings"]');
  const canvasSize = () =>
    page.evaluate(() => {
      const canvas = (window as unknown as TestWindow).__test.map.getCanvas();
      return [canvas.clientWidth, canvas.clientHeight];
    });
  await page.setViewportSize({ width: 915, height: 412 });
  await openApp(page, '/?v=table');
  for (const [width, height, address] of [
    [915, 412, '/?v=table'],
    [844, 360, '/?v=table&beds=2'],
    // Lower than any screen: whatever is left of the listing, the page does not scroll.
    [915, 280, '/?v=table'],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(address);
    await page.waitForTimeout(400); // longer than the pause before the map follows the filters
    await whenIdle(page);
    const closed = { view: await view(page), canvas: await canvasSize() };
    const column = await tableOf(page).boundingBox();

    await tableRows(page).first().click();
    await expect(selection(page).getByRole('button', { name: 'Favourite' })).toBeInViewport({
      ratio: 1,
    });
    // The map is out of sight and of the Tab order, and keeps its size.
    await expect(map).toBeHidden();
    await expect(mapRegion(page)).toHaveCount(0);
    expect(await canvasSize()).toEqual(closed.canvas);
    const open = await selection(page).boundingBox();
    expect(open && column && [open.y, open.height]).toEqual(column && [column.y, column.height]);
    expect(await pageOverflow(page)).toEqual([0, 0]);

    await page.keyboard.press('Escape');
    await expect(map).toBeVisible();
    await page.waitForTimeout(400);
    await whenIdle(page);
    expect(await view(page)).toEqual(closed.view);
    expect(await canvasSize()).toEqual(closed.canvas);
    const [small, hint] = [await map.boundingBox(), await selection(page).boundingBox()];
    expect(small && hint && Math.abs(small.y + small.height - hint.y)).toBeLessThanOrEqual(1);
    expect(await pageOverflow(page)).toEqual([0, 0]);
  }
});

test('the small map of a low window still holds every listing', async ({ page }) => {
  // 144 px of map: the listings fit only from further away than the big map ever goes.
  await page.setViewportSize({ width: 915, height: 412 });
  await openApp(page, '/?v=table');
  await expect.poll(() => roomAroundMarkers(page)).toBeGreaterThanOrEqual(23.5);
  expect((await view(page)).zoom).toBeLessThan(10);

  // The big map does not go that far: back in it, it is no further away than it could be.
  await page.getByRole('radiogroup', { name: 'View' }).getByRole('radio', { name: 'Map' }).click();
  await expect(tableOf(page)).toHaveCount(0);
  await whenIdle(page);
  expect((await view(page)).zoom).toBeGreaterThanOrEqual(10);
});

test('a discard that brings the open listing onto the page leaves the table where it is', async ({
  page,
}) => {
  await openApp(page, '/?v=table&p=2');
  const box = tableOf(page).locator('[data-rows]');
  const id = (await tableRows(page).first().getAttribute('data-row')) ?? '';
  const open = tableOf(page).locator(`tr[data-row="${id}"]`);
  await open.click();
  await expect(selection(page).getByRole('heading', { level: 2 })).toBeVisible();
  // The pages are turned with the listing open: it is the first row of the next one.
  await tableOf(page).getByRole('button', { name: 'Previous', exact: true }).click();
  await expect.poll(() => query(page)).toEqual({ v: 'table', id });
  await expect(open).toHaveCount(0);
  await whenIdle(page);

  // One row less on this page: the open listing is its last row now, far below.
  const third = tableRows(page).nth(2);
  await third.hover();
  await third.getByRole('button', { name: 'Discard' }).click();
  await expect(open).toHaveCount(1);
  await whenIdle(page);
  expect(await box.evaluate((element) => element.scrollTop)).toBe(0);
  expect(await rowsInSight(box)).not.toContain(id);
});

test('the first discard leaves the rows of the table where they are, in a window where its heading is full', async ({
  page,
}) => {
  // 680 px of table: the count, the range and the pager fill the line above it.
  await page.setViewportSize({ width: 1100, height: 800 });
  await openApp(page, '/?v=table');
  const ids = await tableRows(page).evaluateAll((items) =>
    items.slice(0, 4).map((item) => item.getAttribute('data-row') ?? ''),
  );
  const [first = '', , third = '', fourth = ''] = ids;
  const rowOf = (id: string) => tableOf(page).locator(`tr[data-row="${id}"]`);
  const firstTop = async () => (await rowOf(first).boundingBox())?.y;
  const before = await firstTop();
  await rowOf(third).hover();
  const place = await rowOf(third).getByRole('button', { name: 'Discard' }).boundingBox();
  if (!place) {
    throw new Error('The button has no box');
  }
  await page.mouse.move(place.x + place.width / 2, place.y + place.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  await expect(rowOf(third)).toHaveCount(0);
  await expect(tableOf(page).getByText('1 discarded hidden')).toBeVisible();
  await whenIdle(page);
  expect(await firstTop()).toBe(before);

  // The pointer has not moved: the row that came up under it is the one this press discards.
  await expect(rowOf(fourth).getByRole('button', { name: 'Discard' })).toHaveCSS('opacity', '1');
  await page.mouse.down();
  await page.mouse.up();
  await expect(rowOf(fourth)).toHaveCount(0);
  await expect(tableOf(page).getByText('2 discarded hidden')).toBeVisible();
  expect(query(page)).toEqual({ v: 'table' });
});

test('in a low window the credits of the small map, once unfolded, go with the map under what is open', async ({
  page,
}) => {
  await page.setViewportSize({ width: 915, height: 412 });
  await openApp(page, '/?v=table');
  const credits = page.locator('.maplibregl-ctrl-attrib');
  const link = page.getByRole('link', { name: 'MapLibre' });
  // Folded in the small map. Their button unfolds them, and from then on MapLibre's own
  // stylesheet says that they show: the map that is hidden does not take them along.
  await expect(link).toHaveCount(0);
  await page.locator('.maplibregl-ctrl-attrib-button').click();
  await expect(link).toBeVisible();

  await tableRows(page).first().click();
  await expect(selection(page).getByRole('button', { name: 'Favourite' })).toBeVisible();
  await expect(credits).toBeHidden();
  // Nor are they left for the keyboard or a screen reader.
  await expect(link).toHaveCount(0);

  // Back with the map, as the reader left them.
  await page.keyboard.press('Escape');
  await expect(link).toBeVisible();
});

test('a favourite the portal dropped that joins from another device leaves the small map where it is', async ({
  page,
}) => {
  // No mark yet: nothing is loaded besides the active listings. "Everything" will show the one
  // that joins, at a place inside the box the others span: the same box, so the same frame.
  await page.addInitScript(() => sessionStorage.setItem('pi:mock-user-state', '[]'));
  await openApp(page, '/?v=table&mine=all');
  await expect(count(page)).toHaveText('1.177 listings of 1.180');
  // The reader looks closer at one part of the map.
  await jumpTo(page, [-70.58, -33.41], 14);
  const before = await view(page);

  await page.evaluate(() =>
    (window as unknown as TestWindow).__test.markElsewhere({
      property_id: 'MOCK000071',
      status: 'favorite',
    }),
  );
  await returnToTab(page);
  await expect(count(page)).toHaveText('1.178 listings of 1.181');
  await page.waitForTimeout(400); // longer than the pause before the map follows the filters
  await whenIdle(page);
  expect(await view(page)).toEqual(before);
});
