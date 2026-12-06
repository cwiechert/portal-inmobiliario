import {
  collectErrors,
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
// are hidden until asked for.
const ALL = '1.177 of 1.180 active listings';
const BUILDING: [number, number] = [-70.614559, -33.425876];
const BUILDING_KEY = '-33.425876,-70.614559'; // 18 listings, from $730.000 to $2.405.112
// A rectangle over the middle of the searched area; the building is outside it.
const ZONE = '-33.385,-70.6~-33.385,-70.55~-33.425,-70.55~-33.425,-70.6';
const ZONE_IN_URL = /^(-?\d+\.\d+,-?\d+\.\d+~){3}-?\d+\.\d+,-?\d+\.\d+$/;

const bar = (page: Page) => page.getByRole('search', { name: 'Filters' });
const mapRegion = (page: Page) => page.getByRole('region', { name: 'Map of listings' });
/** The heading of the results: how many listings the filters keep. */
const count = (page: Page) => sidePanel(page).getByRole('heading', { level: 2 });
const chips = (page: Page) =>
  bar(page).getByRole('list', { name: 'Filters in use' }).getByRole('listitem');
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

test('each filter narrows the list and the map, and shows as a chip that removes it', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page);
  await expect(count(page)).toHaveText(ALL);
  expect(await features(page)).toBe(1129);
  await expect(chips(page)).toHaveCount(0);

  // Bedrooms: any of the chosen counts.
  await bar(page).getByRole('button', { name: '2 bedrooms', exact: true }).click();
  await bar(page).getByRole('button', { name: '3 bedrooms', exact: true }).click();
  await expect(count(page)).toHaveText('718 of 1.180 active listings');
  await expect.poll(() => features(page)).toBe(691);

  // Price: a typed bound, then the slider with the keyboard (one step is $50.000).
  await bar(page).getByRole('button', { name: 'Price', exact: true }).click();
  const price = page.getByRole('dialog', { name: 'Price per month' });
  await price.getByLabel('To', { exact: true }).fill('2000000');
  await price.getByLabel('To', { exact: true }).press('Enter');
  await expect(count(page)).toHaveText('543 of 1.180 active listings');
  await expect(price.getByLabel('To', { exact: true })).toHaveValue('2.000.000');
  const minimum = price.getByRole('slider', { name: 'Minimum: Price per month' });
  await minimum.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(minimum).toHaveAttribute('aria-valuetext', '$600.000');
  await expect(price.getByLabel('From', { exact: true })).toHaveValue('600.000');
  await page.keyboard.press('Escape');
  await expect(price).toBeHidden();

  // Furnishing: a list with one choice.
  await bar(page).getByRole('combobox', { name: 'Furnishing' }).click();
  await page.getByRole('option', { name: 'Furnished', exact: true }).click();
  await expect(count(page)).toHaveText('109 of 1.180 active listings');

  // Days on market: a range like the price. Its note counts the listings without a known
  // date among those the other filters keep.
  await bar(page).getByRole('button', { name: 'Days on market', exact: true }).click();
  const days = page.getByRole('dialog', { name: 'Days on market' });
  await expect(days).toHaveAccessibleDescription('2 listings have no known date and never match.');
  await days.getByLabel('To', { exact: true }).fill('90');
  await days.getByLabel('To', { exact: true }).press('Enter');
  await expect(count(page)).toHaveText('31 of 1.180 active listings');
  await page.keyboard.press('Escape');
  await expect(days).toBeHidden();

  await expect(chips(page)).toHaveText([
    'Price: $600.000 to $2.000.000',
    'Bedrooms: 2, 3',
    'Furnished',
    'Up to 90 days on market',
  ]);
  await expect
    .poll(() => query(page))
    .toEqual({ beds: '2,3', pmin: '600000', pmax: '2000000', furn: 'yes', dmax: '90' });

  // A chip removes its filter, and the keyboard stays in the line of chips.
  await bar(page).getByRole('button', { name: 'Remove the filter: Furnished' }).click();
  await expect(count(page)).toHaveText('138 of 1.180 active listings');
  await expect(
    bar(page).getByRole('button', { name: 'Remove the filter: Up to 90 days on market' }),
  ).toBeFocused();

  await bar(page).getByRole('button', { name: 'Clear filters' }).click();
  await expect(count(page)).toHaveText(ALL);
  await expect(chips(page)).toHaveCount(0);
  await expect(bar(page).getByRole('searchbox')).toBeFocused();
  await expect.poll(() => query(page)).toEqual({});
  await expect.poll(() => features(page)).toBe(1129);
  expect(errors).toEqual([]);
});

test('a copied address opens the same view in another tab', async ({ page, context }) => {
  await openApp(page);
  await bar(page).getByRole('searchbox').fill('las condes');
  await bar(page).getByRole('button', { name: '2 bedrooms', exact: true }).click();
  await bar(page).getByRole('combobox', { name: 'Furnishing' }).click();
  await page.getByRole('option', { name: 'Unfurnished' }).click();
  await sidePanel(page).getByRole('combobox', { name: 'Order' }).click();
  await page.getByRole('option', { name: 'Price: low to high' }).click();
  await expect
    .poll(() => query(page))
    .toEqual({ q: 'las condes', beds: '2', furn: 'no', sort: 'price_clp.asc' });
  await whenIdle(page);

  const view = async (tab: Page) => ({
    count: await count(tab).textContent(),
    ids: await rowIds(tab),
    features: await features(tab),
    chips: await chips(tab).allTextContents(),
  });
  const original = await view(page);
  expect(original.ids.length).toBeGreaterThan(0);
  expect(original.chips).toEqual(['Text: las condes', 'Bedrooms: 2', 'Unfurnished']);

  // The mock session belongs to one tab, so the new one signs in first.
  const tab = await context.newPage();
  await openApp(tab, page.url());
  expect(await view(tab)).toEqual(original);
  await expect(bar(tab).getByRole('searchbox')).toHaveValue('las condes');
  await expect(bar(tab).getByRole('button', { name: '2 bedrooms', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(bar(tab).getByRole('combobox', { name: 'Furnishing' })).toHaveText('Unfurnished');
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
  await expect.poll(() => query(page)).toEqual({ sort: 'price_clp.asc' });
  await expect(page.getByRole('navigation', { name: 'Pages' })).toContainText('Page 1 of 12');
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

test('the search finds listings by words of the title or by id, and an empty result offers a way out', async ({
  page,
}) => {
  await openApp(page);
  const search = bar(page).getByRole('searchbox');

  // Every word, in any order. The address is written once the typing pauses.
  await search.fill('vitacura 3 bedroom');
  await expect(count(page)).toHaveText('80 of 1.180 active listings');
  await expect(page).toHaveURL(/\?q=vitacura\+3\+bedroom$/);

  await search.fill('mock000061');
  await expect(count(page)).toHaveText('1 of 1.180 active listings');
  await expect(rows(page)).toHaveCount(1);
  await expect.poll(() => features(page)).toBe(1);

  await search.fill('zzzz');
  await expect(count(page)).toHaveText('0 of 1.180 active listings');
  await expect(sidePanel(page)).toContainText('No listing matches these filters.');
  await expect(rows(page)).toHaveCount(0);
  await expect.poll(() => features(page)).toBe(0);

  await sidePanel(page).getByRole('button', { name: 'Clear filters' }).click();
  await expect(count(page)).toHaveText(ALL);
  await expect(search).toHaveValue('');
  await expect(rows(page).first()).toBeFocused();
});

test('typed bounds are put in order, and Reset clears the range', async ({ page }) => {
  await openApp(page);
  await bar(page).getByRole('button', { name: 'Area', exact: true }).click();
  const area = page.getByRole('dialog', { name: 'Area' });

  await area.getByLabel('From', { exact: true }).fill('120');
  await area.getByLabel('To', { exact: true }).fill('60');
  await area.getByLabel('To', { exact: true }).press('Enter');
  await expect.poll(() => query(page)).toEqual({ amin: '60', amax: '120' });
  await expect(area.getByLabel('From', { exact: true })).toHaveValue('60');
  await expect(chips(page)).toHaveText(['Area: 60 m² to 120 m²']);
  await expect(count(page)).not.toHaveText(ALL);

  await area.getByRole('button', { name: 'Reset' }).click();
  await expect.poll(() => query(page)).toEqual({});
  await expect(count(page)).toHaveText(ALL);

  // A thumb moved with the keyboard goes back to its end when the range is reset.
  const smallest = area.getByRole('slider', { name: 'Minimum: Area' });
  await smallest.focus();
  await page.keyboard.press('ArrowRight');
  await expect(smallest).not.toHaveAttribute('aria-valuetext', 'No minimum');
  await expect.poll(() => Object.keys(query(page))).toEqual(['amin']);
  await area.getByRole('button', { name: 'Reset' }).click();
  await expect(smallest).toHaveAttribute('aria-valuetext', 'No minimum');
  await expect.poll(() => query(page)).toEqual({});
});

test('the days on market are a range: its fields, its slider, its chip and the address', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page);
  await bar(page).getByRole('button', { name: 'Days on market', exact: true }).click();
  const days = page.getByRole('dialog', { name: 'Days on market' });
  const from = days.getByLabel('From', { exact: true });
  const to = days.getByLabel('To', { exact: true });
  const lower = days.getByRole('slider', { name: 'Minimum: Days on market' });
  const upper = days.getByRole('slider', { name: 'Maximum: Days on market' });

  // The note about the listings without a known date: written in the popover, and said with
  // its name when it opens.
  const note = '30 listings have no known date and never match.';
  await expect(days.getByText(note)).toBeVisible();
  await expect(days).toHaveAccessibleDescription(note);
  await expect(lower).toHaveAttribute('aria-valuetext', 'No minimum');
  await expect(upper).toHaveAttribute('aria-valuetext', 'No limit');

  // By its fields. Any bound leaves those 30 out, even "from zero days".
  await from.fill('0');
  await from.press('Enter');
  await expect(count(page)).toHaveText('1.147 of 1.180 active listings');
  await expect(chips(page)).toHaveText(['0 days or more on market']);
  await from.fill('3');
  await to.fill('30');
  await to.press('Enter');
  await expect(count(page)).toHaveText('89 of 1.180 active listings');
  await expect(chips(page)).toHaveText(['3 to 30 days on market']);
  await expect(days).toContainText('3 days to 30 days');
  await expect.poll(() => query(page)).toEqual({ dmin: '3', dmax: '30' });
  // The button of the bar is named with the range it holds, after the text it shows.
  await expect(
    bar(page).getByRole('button', { name: 'Days on market: 3 days to 30 days', exact: true }),
  ).toHaveText('Days on market');

  // By its slider, with the keyboard: a step is one day, and one day is said in the singular.
  await lower.focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(lower).toHaveAttribute('aria-valuetext', '1 day');
  await expect(from).toHaveValue('1');
  await expect(count(page)).toHaveText('173 of 1.180 active listings');
  await expect(chips(page)).toHaveText(['1 to 30 days on market']);

  // A short range paints the bar its listings are in.
  await expect(days.locator('.bg-chart-3')).not.toHaveCount(0);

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
  await expect(count(page)).toHaveText('1.107 of 1.180 active listings');
  await expect(chips(page)).toHaveText(['1 day or more on market']);
  await expect.poll(() => query(page)).toEqual({ dmin: '1' });

  // The address alone brings the same view back.
  await page.reload();
  await whenIdle(page);
  await expect(count(page)).toHaveText('1.107 of 1.180 active listings');
  await expect(chips(page)).toHaveText(['1 day or more on market']);
  await bar(page).getByRole('button', { name: 'Days on market: from 1 day', exact: true }).click();
  await expect(from).toHaveValue('1');
  await expect(to).toHaveValue('');
  await expect(lower).toHaveAttribute('aria-valuetext', '1 day');

  // Reset clears the range, and so does its chip.
  await days.getByRole('button', { name: 'Reset' }).click();
  await expect.poll(() => query(page)).toEqual({});
  await expect(count(page)).toHaveText(ALL);
  await expect(chips(page)).toHaveCount(0);
  await to.fill('7');
  await to.press('Enter');
  await expect(count(page)).toHaveText('183 of 1.180 active listings');
  await expect(chips(page)).toHaveText(['Up to 7 days on market']);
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
  await page.keyboard.press('Escape');
  await expect(days).toBeHidden();
  await bar(page)
    .getByRole('button', { name: 'Remove the filter: Up to 7 days on market' })
    .click();
  await expect(count(page)).toHaveText(ALL);
  await expect(chips(page)).toHaveCount(0);
  await expect.poll(() => query(page)).toEqual({});
  expect(errors).toEqual([]);
});

test('an address from before the range, with `age`, opens without that filter', async ({
  page,
}) => {
  await openApp(page, '/?age=30');
  await expect(count(page)).toHaveText(ALL);
  await expect(chips(page)).toHaveCount(0);
  // There is no list of "Listed" any more.
  await expect(bar(page).getByRole('combobox', { name: 'Listed' })).toHaveCount(0);

  // Next to a filter of today it is still left alone.
  await page.goto('/?age=30&dmax=7');
  await whenIdle(page);
  await expect(count(page)).toHaveText('183 of 1.180 active listings');
  await expect(chips(page)).toHaveText(['Up to 7 days on market']);
});

test('outliers stay out of the results until they are asked for', async ({ page }) => {
  await openApp(page);
  const panel = sidePanel(page);
  await expect(panel).toContainText('3 outliers hidden');

  await panel.getByRole('button', { name: 'Show outliers' }).click();
  await expect(count(page)).toHaveText('1.180 active listings');
  await expect(panel).toContainText('3 outliers shown');
  await expect(chips(page)).toHaveText(['Outliers shown']);
  await expect.poll(() => query(page)).toEqual({ outl: 'true' });
  await expect.poll(() => features(page)).toBe(1132);

  await panel.getByRole('button', { name: 'Hide outliers' }).click();
  await expect(count(page)).toHaveText(ALL);
  await expect.poll(() => query(page)).toEqual({});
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

  await bar(page).getByRole('searchbox').fill('zzzz');
  await expect(panel.getByRole('status')).toHaveText(
    'This listing does not match the current filters.',
  );
  await expect(page).toHaveURL(new RegExp(`\\?id=${first}&q=zzzz$`));

  // Closing does not go back to the address from before the filter. With no row to return to,
  // the keyboard is on the count.
  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(count(page)).toHaveText('0 of 1.180 active listings');
  await expect(page).toHaveURL(/\?q=zzzz$/);
  await expect(count(page)).toBeFocused();
});

test('text typed just before a listing is opened is still there after it is closed', async ({
  page,
}) => {
  await openApp(page);
  const search = bar(page).getByRole('searchbox');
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
  await bar(page)
    .getByRole('button', { name: beds === '1' ? '2 bedrooms' : '1 bedroom', exact: true })
    .click();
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
  const search = bar(page).getByRole('searchbox');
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

  const matching = await rows(page).count();
  expect(matching).toBeGreaterThan(0);
  expect(matching).toBeLessThan(18);
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText(
    `${matching} listings at this location`,
  );
  await expect(panel).toContainText(
    `${18 - matching} more at this location do not match the current filters.`,
  );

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

  await expect(count(page)).toHaveText('436 of 1.180 active listings');
  await expect(chips(page)).toHaveText(['Zone drawn on the map']);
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
  await expect(count(page)).toHaveText(/^\d+ of 1\.180 active listings$/);
  await expect(count(page)).not.toHaveText(ALL);
  await expect(chips(page)).toHaveText(['Zone drawn on the map']);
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

  // Esc closes an open filter first, and the drawing goes on.
  await bar(page).getByRole('button', { name: 'Price', exact: true }).click();
  const price = page.getByRole('dialog', { name: 'Price per month' });
  await expect(price).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(price).toBeHidden();
  await expect(strip).toContainText('2 corners');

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
