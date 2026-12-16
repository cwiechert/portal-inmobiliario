import {
  chooseMode,
  collectErrors,
  count,
  expect,
  jumpTo,
  type Locator,
  markerPoint,
  mode,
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

// The two modes, rents and sales (`?op=sale`), which are never shown together. Mock mode: 1,180
// rents and 600 sales listed (302 of them houses); one sale, SALE100024, is an outlier.
// Whatever is said of a mode "not in memory" starts after a reload: the mock's listings are read
// again then, in half a second.

const RENTS = '1.177 homes for rent of 1.180 active listings';
const SALES = '599 homes for sale of 600 active listings';
/** A house at UF 110.000: the longest price a row can show. */
const DEAR = 'SALE100021';
const SINGLE_KEY = '-33.404826,-70.564239'; // MOCK000061, the 274th of the rents (page 3)

const details = (page: Page) => page.getByRole('region', { name: 'Listing details' });
const tableOf = (page: Page) => page.getByRole('region', { name: 'Table of listings' });
const mapRegion = (page: Page) => page.getByRole('region', { name: 'Map of listings' });

function camera(page: Page) {
  return page.evaluate(() => {
    const { map } = (window as unknown as TestWindow).__test;
    const { lng, lat } = map.getCenter();
    return { lng, lat, zoom: map.getZoom() };
  });
}

const locations = (page: Page) =>
  page.evaluate(() => (window as unknown as TestWindow).__test.featureCount());

const failNextListings = (page: Page) =>
  page.evaluate(() => (window as unknown as TestWindow).__test.failNextListings());

/** The mock without these kinds, from the next time the page loads. */
async function leaveOut(page: Page, ...kinds: string[]) {
  await page.addInitScript(
    (left) => sessionStorage.setItem('pi:mock-empty-kinds', JSON.stringify(left)),
    kinds,
  );
}

/**
 * Writes down every text the results show from now on: their heading, what stands in the place
 * of the rows or of an open listing, and what a screen reader hears of the count. A load of the
 * mock is over in half a second: too short to look at from the test.
 */
async function recordTexts(page: Page) {
  await page.evaluate(() => {
    const seen: Record<string, string[]> = { heading: [], panel: [], said: [] };
    const look = (name: string, selector: string) => {
      const text = document.querySelector(selector)?.textContent ?? '';
      const list = seen[name] ?? [];
      if (list.at(-1) !== text) {
        list.push(text);
      }
    };
    const lookAtAll = () => {
      look('heading', '[data-results-count]');
      look('panel', 'section[aria-label="Listing details"]');
      look('said', '[data-results-said]');
    };
    lookAtAll();
    new MutationObserver(lookAtAll).observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    (window as unknown as { seen: typeof seen }).seen = seen;
  });
}

const recorded = (page: Page) =>
  page.evaluate(() => (window as unknown as { seen: Record<string, string[]> }).seen);

/** The height of the rows, and how far a box scrolls sideways: it never should. */
const shapeOf = (box: Locator, row: string) =>
  box.evaluate(
    (element, selector) => ({
      heights: [
        ...new Set(
          [...element.querySelectorAll(selector)].map((item) =>
            Math.round(item.getBoundingClientRect().height),
          ),
        ),
      ],
      sideways: element.scrollWidth - element.clientWidth,
    }),
    row,
  );

test('the header swaps the rents and the sales; what means the same in both stays, and Back returns', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page, '/?beds=3&pmax=2000000&furn=no&sort=total_clp.asc&p=2');
  await jumpTo(page, [-70.58, -33.41], 13);
  const before = await camera(page);
  const rents = await count(page).textContent();
  await expect(mode(page, 'Rent')).toBeChecked();

  await chooseMode(page, 'Sale');
  await whenIdle(page);
  // The bedrooms and the order stay. A price in pesos of one says nothing about the other, and
  // nothing says whether a home for sale is furnished.
  await expect.poll(() => query(page)).toEqual({ op: 'sale', beds: '3', sort: 'total_clp.asc' });
  await expect(mode(page, 'Sale')).toBeChecked();
  await expect(count(page)).toHaveText('145 homes for sale of 600 active listings');
  const ids = await rowIds(page);
  expect(ids).toHaveLength(100);
  expect(ids.every((id) => id.startsWith('SALE'))).toBe(true);
  expect(await locations(page)).toBeGreaterThan(100);
  expect(await camera(page)).toEqual(before);

  // A click on the mode already showing changes nothing.
  await chooseMode(page, 'Sale');
  await expect(mode(page, 'Sale')).toBeChecked();

  await page.goBack();
  await whenIdle(page);
  await expect
    .poll(() => query(page))
    .toEqual({ beds: '3', pmax: '2000000', furn: 'no', sort: 'total_clp.asc', p: '2' });
  await expect(mode(page, 'Rent')).toBeChecked();
  await expect(count(page)).toHaveText(rents ?? '');
  expect((await rowIds(page)).every((id) => id.startsWith('MOCK'))).toBe(true);
  expect(await camera(page)).toEqual(before);
  expect(errors).toEqual([]);
});

test('a sale says its price in UF and in pesos, and nothing about a rent', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page, `/?op=sale&id=${DEAR}`);
  const panel = details(page);
  await expect(panel.getByText('UF 110.000', { exact: true })).toBeVisible();
  await expect(panel).toContainText('$4.561.419.500 · UF of 04-12-2026: $41.467,45');
  await expect(panel).toContainText('UF 122,2/m²');
  await expect(panel).not.toContainText('per month');
  await expect(panel).not.toContainText('common expenses');
  // The fee its page states is in no figure of the app: it stays among what the page says.
  await expect(panel).toContainText('Gastos comunes900.000 CLP');
  await panel.getByRole('button', { name: 'Close' }).click();

  // The price of a range is the price, not one per month, and there is nothing to add to it.
  const filters = page.getByRole('search', { name: 'Filters' });
  const price = filters.getByRole('group', { name: 'Price', exact: true });
  await expect(price.getByLabel('To', { exact: true })).toBeVisible();
  await expect(price).toHaveAccessibleDescription(
    'In UF. A price published in pesos counts at the UF of today.',
  );
  // Its slider goes in steps of 250 UF.
  const most = price.getByRole('slider', { name: 'Maximum: Price' });
  await most.focus();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => Number(query(page).pmax) % 250).toBe(0);
  await expect(most).toHaveAttribute('aria-valuetext', /^UF [\d.]+$/);
  await expect(filters.getByRole('button', { name: /^New only/ })).toBeVisible();
  await expect(filters.getByRole('button', { name: /^Furnished/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the sales are filtered and ordered by their UF, also the one published in pesos', async ({
  page,
}) => {
  const errors = collectErrors(page);
  // SALE100022 was published at $1.968.000.000, which are UF 47.458,91 of the day.
  await openApp(page, '/?op=sale&pmin=47400&pmax=47500');
  const row = sidePanel(page).locator('[data-row="SALE100022"]');
  await expect(row).toContainText('UF 47.459 $1.968.000.000');
  const filters = page.getByRole('search', { name: 'Filters' });
  const price = filters.getByRole('group', { name: 'Price', exact: true });
  await expect(price).toContainText('UF 47.400 to UF 47.500');
  await row.click();
  await expect(details(page)).toContainText(
    'Published at $1.968.000.000 · UF of 04-12-2026: $41.467,45',
  );
  await details(page).getByRole('button', { name: 'Close' }).click();

  // The price per m² in UF too. A bound is whole: what is typed after the comma is left out.
  const perM2 = filters.getByRole('group', { name: 'Price per m²', exact: true });
  await price.getByRole('button', { name: 'Remove the filter: Price' }).click();
  await perM2.getByLabel('To', { exact: true }).fill('62,5');
  await perM2.getByLabel('To', { exact: true }).press('Enter');
  await expect(perM2).toContainText('up to UF 62');
  await expect.poll(() => query(page)).toEqual({ op: 'sale', ppmax: '62' });
  const figures = await rows(page).evaluateAll((items) =>
    items.map((item) =>
      Number(/UF ([\d,]+)\/m²/.exec(item.textContent ?? '')?.[1]?.replace(',', '.')),
    ),
  );
  expect(figures.length).toBeGreaterThan(0);
  expect(Math.max(...figures)).toBeLessThanOrEqual(62);
  expect(errors).toEqual([]);
});

test('the popup of a sale is as low as that of a rent, with the flat whole on one line', async ({
  page,
}) => {
  await openApp(page);
  const popup = page.locator('.listing-popup');
  const hoverAt = async (center: [number, number], key: string) => {
    await jumpTo(page, center, 17);
    const marker = await markerPoint(page, key);
    await page.mouse.move(marker.x, marker.y);
    await expect(popup).toBeVisible();
    return (await popup.boundingBox())?.height ?? 0;
  };
  // Two houses. One line more, and the popup would not fit over every marker of the small map
  // in a low window.
  const rent = await hoverAt([-70.56399, -33.407817], '-33.407817,-70.563990');
  await expect(popup).toContainText('$2.616.000');
  await page.mouse.move(5, 5);
  await expect(popup).toHaveCount(0);
  await chooseMode(page, 'Sale');
  const sale = await hoverAt([-70.613914, -33.42271], '-33.422710,-70.613914'); // SALE100021
  expect(sale).toBe(rent);
  const flat = popup.getByText('UF 122,2/m²');
  await expect(flat).toContainText(' m² · UF 122,2/m²');
  expect(await flat.evaluate((line) => line.scrollWidth - line.clientWidth)).toBe(0);
});

test('the longest price fits in a row of the list and of the table', async ({ page }) => {
  await openApp(page, `/?op=sale&sort=total_clp.desc`);
  const first = rows(page).first();
  await expect(first).toHaveAttribute('data-row', DEAR);
  await expect(first).toContainText('UF 110.000 $4.561.419.500');
  await expect(first).not.toContainText('rent only');
  expect(await shapeOf(sidePanel(page).locator('[data-rows]'), '[data-row]')).toEqual({
    heights: [81],
    sideways: 0,
  });

  // In the table too, at the narrowest width that shows the title, and without the column that
  // would be empty for every sale.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/?op=sale&sort=total_clp.desc&v=table`);
  await whenIdle(page);
  await expect(tableOf(page).locator(`[data-row="${DEAR}"]`)).toContainText(
    'UF 110.000 $4.561.419.500',
  );
  expect(await shapeOf(tableOf(page).locator('[data-rows]'), 'tbody tr')).toEqual({
    heights: [36],
    sideways: 0,
  });
  const headers = tableOf(page).getByRole('columnheader');
  await expect(headers).toHaveText([
    'My marks',
    'Price',
    'Price per m²',
    'Beds',
    'Baths',
    'Area',
    'Listed',
    'Title',
  ]);
  await chooseMode(page, 'Rent');
  await expect(tableOf(page).getByRole('columnheader', { name: 'Furnished' })).toBeVisible();
});

test('of every filter only the prices and the furnishing go with the change of mode', async ({
  page,
}) => {
  const kept = {
    ...{
      v: 'table',
      q: 'bedroom',
      type: 'house',
      beds: '3,4',
      baths: '2',
      amin: '40',
      amax: '900',
    },
    ...{ dmin: '0', dmax: '60', fresh: 'true', mine: 'all', outl: 'true', sort: 'area_m2.desc' },
    zone: '-33.385,-70.6~-33.385,-70.55~-33.425,-70.55~-33.425,-70.6',
  };
  const gone = {
    ...{ pmin: '100000', pmax: '9000000', ppmin: '1000', ppmax: '90000', furn: 'no', p: '2' },
    loc: SINGLE_KEY,
  };
  await openApp(page, `/?${new URLSearchParams({ ...kept, ...gone })}`);
  await chooseMode(page, 'Sale');
  // The address writes the zone in digits of its own.
  const left = () => {
    const { zone, ...rest } = query(page);
    return { ...rest, corners: zone?.split('~').length };
  };
  const { zone, ...rest } = kept;
  await expect.poll(left).toEqual({ ...rest, op: 'sale', corners: zone.split('~').length });
  await whenIdle(page);
  await expect(count(page)).toHaveText('2 listings of 600');
});

test('the choice of the mode closes what is open and keeps the keyboard; a zone being drawn goes on', async ({
  page,
}) => {
  await openApp(page, '/?id=MOCK000061');
  await expect(details(page)).toBeVisible();
  await mode(page, 'Rent').focus();
  await page.keyboard.press('ArrowRight');
  // The arrow moves the focus a moment later: Enter before that is pressed on Rent.
  await expect(mode(page, 'Sale')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => query(page)).toEqual({ op: 'sale' });
  await expect(details(page)).toHaveCount(0);
  await whenIdle(page);
  await expect(count(page)).toHaveText(SALES);
  await expect(mode(page, 'Sale')).toBeFocused();

  // Back opens what was open.
  await page.goBack();
  await expect(details(page)).toContainText('MOCK000061');
  await details(page).getByRole('button', { name: 'Close' }).click();
  await whenIdle(page);

  await mapRegion(page).getByRole('button', { name: 'Draw zone' }).click();
  const point = await markerPoint(page, SINGLE_KEY);
  await page.mouse.click(point.x, point.y);
  await expect(mapRegion(page)).toContainText('1 corner');
  await chooseMode(page, 'Sale');
  await whenIdle(page);
  await expect(mapRegion(page)).toContainText('1 corner');
});

test('while the other mode loads the screen says so', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page, '/?op=sale');
  await expect(count(page)).toHaveText(SALES);
  await recordTexts(page);

  await chooseMode(page, 'Rent');
  await whenIdle(page);
  await expect(count(page)).toHaveText(RENTS);
  const { heading, said } = await recorded(page);
  // Never a count of nothing: from the sales to the line that says they load, and to the rents.
  expect(heading?.slice(0, 2)).toEqual([SALES, 'Loading listings for rent…']);
  expect(heading?.at(-1)).toBe(RENTS);
  expect(heading?.some((text) => text.startsWith('0 '))).toBe(false);
  // Heard once, without the figures.
  expect(said).toEqual([
    '599 of 600 listings match.',
    'Loading listings for rent…',
    '1.177 of 1.180 listings match.',
  ]);

  // Both are in memory now: back at once, with nothing to wait for.
  await chooseMode(page, 'Sale');
  await expect(count(page)).toHaveText(SALES);
  expect((await recorded(page)).heading?.slice(-2)).toEqual([RENTS, SALES]);
  expect(errors).toEqual([]);
});

for (const { view, address } of [
  { view: 'list', address: '/?p=3&id=MOCK000061' },
  { view: 'table', address: '/?v=table&p=3&id=MOCK000061' },
]) {
  test(`Back to a listing of the mode that is not in memory opens it once it has loaded (${view})`, async ({
    page,
  }) => {
    await openApp(page, address);
    await chooseMode(page, 'Sale');
    await expect.poll(() => query(page).op).toBe('sale');
    // Read again with the sales on screen, the page holds no rent.
    await page.reload();
    await whenIdle(page);
    await expect(count(page)).toHaveText(SALES);
    await recordTexts(page);

    await page.goBack();
    await expect(details(page)).toContainText('MOCK000061');
    await whenIdle(page);
    expect(query(page)).toEqual(Object.fromEntries(new URLSearchParams(address.slice(2))));
    await expect(count(page)).toHaveText(RENTS);
    const row = page.locator('[data-row="MOCK000061"]');
    await expect(row).toHaveCount(1);
    await expect(details(page)).toBeFocused();
    if (view === 'table') {
      // Far down its page: it was brought into view once the rows were there.
      await expect(row).toBeInViewport();
    }
    // It was never taken for a listing that is not there.
    expect((await recorded(page)).panel?.join()).not.toContain('is not among');
  });
}

test('a favourite the portal dropped opens after the change of mode, and is never "not among" the listings', async ({
  page,
}) => {
  await openApp(page, '/?mine=fav&id=MOCK000071');
  await expect(details(page)).toContainText('Not seen since');
  await chooseMode(page, 'Sale');
  await expect.poll(() => query(page)).toEqual({ op: 'sale', mine: 'fav' });
  await page.reload();
  await whenIdle(page);
  await recordTexts(page);
  await page.goBack();
  await expect(details(page)).toContainText('Not seen since');
  expect((await recorded(page)).panel?.join()).not.toContain('is not among');
});

test('a favourite the portal dropped is still there on the way back from a sale that got a star', async ({
  page,
}) => {
  await openApp(page, '/?id=MOCK000071');
  await expect(details(page)).toContainText('Not seen since');
  await recordTexts(page);
  await chooseMode(page, 'Sale');
  await whenIdle(page);
  // One more id among the kept ones, of a listing that is no rent: the reading of the kept
  // rents that is made for it must not take away the ones that are there.
  const item = sidePanel(page).getByRole('listitem').first();
  await item.hover();
  await item.getByRole('button', { name: 'Favourite' }).click();
  await whenIdle(page);
  await page.goBack();
  await expect(details(page)).toContainText('Not seen since');
  await whenIdle(page);
  expect((await recorded(page)).panel?.join()).not.toContain('is not among');
});

test('listings that cannot be loaded say so in their place, next to a Retry; the other mode still works', async ({
  page,
}) => {
  await openApp(page);
  await failNextListings(page);
  await chooseMode(page, 'Sale');
  await expect(count(page)).toHaveText('Listings for sale not loaded');
  const panel = sidePanel(page);
  await expect(panel).toContainText('No connection to the server.');
  await expect(page.locator('[data-results-said]')).toHaveText(
    'Listings for sale not loaded. No connection to the server. Check the internet connection and try again.',
  );
  await expect(rows(page)).toHaveCount(0);
  await expect(panel.getByRole('navigation', { name: 'Pages' })).toHaveCount(0);
  await whenIdle(page);
  expect(await locations(page)).toBe(0);

  await chooseMode(page, 'Rent');
  await expect(count(page)).toHaveText(RENTS);
  // To the sales again: that is one more try, which this time fails too.
  await failNextListings(page);
  await chooseMode(page, 'Sale');
  await expect(count(page)).toHaveText('Listings for sale not loaded');

  // The button goes away as it is pressed: the focus goes to the heading, and stays there.
  await panel.getByRole('button', { name: 'Retry' }).focus();
  await page.keyboard.press('Enter');
  await expect(count(page)).toBeFocused();
  await expect(count(page)).toHaveText(SALES);
  await expect(count(page)).toBeFocused();
  await expect(rows(page)).toHaveCount(100);
});

test('the heading that got the focus as a panel closed over no rows keeps it when the load fails', async ({
  page,
}) => {
  await openApp(page, '/?id=MOCK000061');
  await chooseMode(page, 'Sale');
  await expect.poll(() => query(page)).toEqual({ op: 'sale' });
  await whenIdle(page);
  await page.goBack();
  await expect(details(page)).toBeVisible();
  await page.reload();
  await whenIdle(page);
  await details(page).getByRole('button', { name: 'Close' }).focus();

  await failNextListings(page);
  await page.goForward();
  await expect(count(page)).toContainText('Loading listings for sale…');
  await expect(count(page)).toBeFocused();
  await expect(count(page)).toHaveText('Listings for sale not loaded');
  await expect(count(page)).toBeFocused();
});

test('without a connection a mode says that it was not loaded, and it loads when there is one', async ({
  context,
  page,
}) => {
  await openApp(page);
  await context.setOffline(true);
  await chooseMode(page, 'Sale');
  await expect(count(page)).toHaveText('Listings for sale not loaded');
  const panel = sidePanel(page);
  await expect(panel).toContainText('No connection to the server.');
  await panel.getByRole('button', { name: 'Retry' }).click();
  await expect(count(page)).toHaveText('Listings for sale not loaded');
  // What was loaded is there all the same.
  await chooseMode(page, 'Rent');
  await expect(count(page)).toHaveText(RENTS);
  await chooseMode(page, 'Sale');
  await expect(panel).toContainText('No connection to the server.');

  await context.setOffline(false);
  await expect(count(page)).toHaveText(SALES);
  await expect(panel).not.toContainText('No connection to the server.');
});

test('sales that cannot be loaded when the app opens leave the choice of the rents', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('pi:mock-fail-listings') === null) {
      sessionStorage.setItem('pi:mock-fail-listings', '2');
    }
  });
  await page.goto('/?op=sale');
  await page.getByLabel('Email').fill('demo@example.com');
  await page.getByLabel('Password').fill('demo');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toContainText('No connection to the server.');
  await chooseMode(page, 'Rent');
  await expect(count(page)).toHaveText(RENTS);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('without a connection the first view says so too, and Retry does not take that away', async ({
  context,
  page,
}) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('pi:mock-fail-listings') === null) {
      sessionStorage.setItem('pi:mock-fail-listings', '2');
    }
  });
  await page.goto('/');
  await page.getByLabel('Email').fill('demo@example.com');
  await page.getByLabel('Password').fill('demo');
  await page.getByRole('button', { name: 'Sign in' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('No connection to the server.');
  await context.setOffline(true);
  await alert.getByRole('button', { name: 'Retry' }).click();
  // The reading waits for a connection: nothing is on its way, so nothing says "Loading".
  await page.waitForTimeout(500);
  await expect(alert).toContainText('No connection to the server.');
  await expect(page.getByText('Loading listings for rent')).toHaveCount(0);

  await context.setOffline(false);
  await expect(count(page)).toHaveText(RENTS);
  await expect(alert).toHaveCount(0);
});

test('a note being typed as the mode changes is saved', async ({ page }) => {
  await openApp(page, '/?id=MOCK000061');
  await details(page).getByRole('textbox', { name: 'Note' }).fill('Ask about the garden');
  // A press as long as a person's: it takes the focus from the field, which saves the note, and
  // the panel goes only when the button is let go.
  await mode(page, 'Sale').click({ delay: 50 });
  await expect(count(page)).toHaveText(SALES);
  await whenIdle(page);
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
  await page.goBack();
  await expect(details(page).getByRole('textbox', { name: 'Note' })).toHaveValue(
    'Ask about the garden',
  );
});

test('a note that could not be saved as the mode changed is said, and Retry saves it', async ({
  page,
}) => {
  await openApp(page, '/?id=MOCK000061');
  await chooseMode(page, 'Sale');
  await expect(page).toHaveURL(/op=sale/);
  await whenIdle(page);
  await page.goBack();
  const note = details(page).getByRole('textbox', { name: 'Note' });
  await note.fill('Ask about the garden');
  await page.evaluate(() => (window as unknown as TestWindow).__test.failNextWrite());
  // Forward changes the mode with the field still focused: the panel saves the note as it goes,
  // once.
  await page.goForward();
  await expect(mode(page, 'Sale')).toBeChecked();
  const message = page.locator('[data-sonner-toast]', {
    hasText: 'The note could not be saved.',
  });
  await expect(message).toBeVisible();
  await message.getByRole('button', { name: 'Retry' }).click();
  await whenIdle(page);
  await page.goBack();
  await expect(note).toHaveValue('Ask about the garden');
});

test('a mode without listings is empty and says that, whatever the filters', async ({ page }) => {
  const errors = collectErrors(page);
  await leaveOut(page, 'sale-apartment', 'sale-house');
  await openApp(page);
  await expect(count(page)).toHaveText(RENTS);

  await chooseMode(page, 'Sale');
  await whenIdle(page);
  const panel = sidePanel(page);
  await expect(count(page)).toHaveText('0 homes for sale');
  await expect(panel).toContainText('There are no listings for sale yet.');
  await expect(page.locator('[data-results-said]')).toHaveText(
    'There are no listings for sale yet.',
  );
  await expect(panel.getByRole('navigation', { name: 'Pages' })).toHaveCount(0);
  expect(await locations(page)).toBe(0);
  await expect(mapRegion(page)).toBeVisible();

  // A range has no slider with nothing to measure, and can be typed all the same.
  const price = page.getByRole('group', { name: 'Price', exact: true });
  await expect(price.getByRole('slider')).toHaveCount(0);
  await price.getByLabel('From', { exact: true }).fill('300000000');
  await page.keyboard.press('Enter');
  await expect.poll(() => query(page)).toEqual({ op: 'sale', pmin: '300000000' });
  // No filter hides anything here: there is none to clear in the place of the rows.
  await expect(panel).toContainText('There are no listings for sale yet.');
  await expect(panel.getByRole('button', { name: 'Clear filters' })).toHaveCount(0);

  // The table says the same.
  await page.goto('/?op=sale&v=table');
  await whenIdle(page);
  await expect(tableOf(page)).toContainText('There are no listings for sale yet.');
  await expect(count(page)).toHaveText('0 homes for sale');
  expect(errors).toEqual([]);
});

test('the favourites of an empty mode lead back to it', async ({ page }) => {
  await leaveOut(page, 'sale-apartment', 'sale-house');
  await openApp(page, '/?op=sale&mine=fav');
  const panel = sidePanel(page);
  await expect(panel).toContainText('No favourites for sale yet. The star on a listing keeps it');
  await panel.getByRole('button', { name: 'Clear filters' }).click();
  // No row to go to: the focus is on the count, and the mode is as empty as before.
  await expect(panel).toContainText('There are no listings for sale yet.');
  await expect(count(page)).toBeFocused();
  // The three favourites of the account are rents.
  await page.goto('/?mine=fav');
  await whenIdle(page);
  await expect(count(page)).toHaveText('3 favourites');
});

test('a type that is not loaded yet is a filter that finds nothing', async ({ page }) => {
  await leaveOut(page, 'sale-apartment');
  await openApp(page, '/?op=sale&type=apartment');
  await expect(count(page)).toHaveText('0 apartments for sale of 302 active listings');
  const panel = sidePanel(page);
  await expect(panel).toContainText('No listing matches these filters.');
  await panel.getByRole('button', { name: 'Clear filters' }).click();
  await expect(count(page)).toHaveText('301 homes for sale of 302 active listings');
  await expect(rows(page).first()).toBeFocused();
});

test('the other mode starts at the top of its list', async ({ page }) => {
  await openApp(page);
  const list = sidePanel(page).locator('[data-rows]');
  await list.evaluate((element) => element.scrollTo({ top: 3000 }));
  await expect.poll(() => list.evaluate((element) => element.scrollTop)).toBe(3000);
  await chooseMode(page, 'Sale');
  await whenIdle(page);
  await expect(count(page)).toHaveText(SALES);
  expect(await list.evaluate((element) => element.scrollTop)).toBe(0);
});

test('a load of several pages says how far it is', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('pi:mock-sales', '15000'));
  await openApp(page);
  await recordTexts(page);
  await chooseMode(page, 'Sale');
  await whenIdle(page);
  await expect(count(page)).toHaveText('14.999 homes for sale of 15.000 active listings');
  const { heading, said } = await recorded(page);
  // The three parts of the load are asked for at once: 1,000 of each come first, and nothing
  // is said of how many there are before every part has said its own.
  const loading = heading?.filter((text) => text.startsWith('Loading')) ?? [];
  expect(loading.slice(0, 2)).toEqual([
    'Loading listings for sale…',
    'Loading listings for sale… 3.000 of 15.000',
  ]);
  expect(loading.slice(1).every((text) => text.endsWith(' of 15.000'))).toBe(true);
  // Heard once, without the figures.
  expect(said?.filter((text) => text.startsWith('Loading'))).toEqual([
    'Loading listings for sale…',
  ]);
});

test('with as many sales as the real ones, the markers are lighter from far away', async ({
  page,
}) => {
  // Some 15,000, at more than 3,000 places: no paper edge and a little transparent far away.
  await page.addInitScript(() => sessionStorage.setItem('pi:mock-sales', '15000'));
  const errors = collectErrors(page);
  await openApp(page, '/?op=sale');
  await expect(count(page)).toHaveText('14.999 homes for sale of 15.000 active listings');
  const opacity = () =>
    page.evaluate(() =>
      (window as unknown as TestWindow).__test.map.getPaintProperty(
        'loc-circles',
        'circle-opacity',
      ),
    );
  const LIGHT = ['interpolate', ['linear'], ['zoom'], 12, 0.8, 14, 1];
  expect(await locations(page)).toBeGreaterThan(3000);
  expect(await opacity()).toEqual(LIGHT);

  // Filters that leave fewer than 3,000 places bring the usual markers back.
  const filters = page.getByRole('search', { name: 'Filters' });
  await filters.getByRole('button', { name: /^Apartments / }).click();
  await whenIdle(page);
  expect(await locations(page)).toBeGreaterThan(3000);
  expect(await opacity()).toEqual(LIGHT);
  await filters.getByRole('button', { name: /^3 bedrooms / }).click();
  await whenIdle(page);
  expect(await locations(page)).toBeLessThanOrEqual(3000);
  expect(await opacity()).toBe(1);
  expect(errors).toEqual([]);
});
