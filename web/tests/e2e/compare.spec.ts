import {
  chooseMode,
  collectErrors,
  count,
  expect,
  openApp,
  type Page,
  query,
  sidePanel,
  type TestWindow,
  test,
  whenIdle,
} from './helpers.ts';

// The comparison of two to four listings (design amendment 29): picked on their rows, in the
// table or in their panel, kept in a bar at the foot of the page, and shown side by side over
// the whole page. Mock mode: the newest rents are MOCK000118, 195, 216 and 230.

const A = 'MOCK000118';
const B = 'MOCK000216';
const C = 'MOCK000230';

const row = (page: Page, id: string) => sidePanel(page).locator(`[data-row="${id}"]`);
/** A row of the list together with the buttons next to it. */
const item = (page: Page, id: string) =>
  sidePanel(page)
    .getByRole('listitem')
    .filter({ has: page.locator(`[data-row="${id}"]`) });
const pick = (page: Page, id: string) => item(page, id).getByRole('button', { name: 'Compare' });
const details = (page: Page) => page.getByRole('region', { name: 'Listing details' });
const message = (page: Page, text: string) =>
  page.locator('[data-sonner-toast]').filter({ hasText: text });

/** The bar of the picked listings. */
const tray = (page: Page) => page.getByRole('region', { name: 'Comparison', exact: true });
const picked = (page: Page) => tray(page).getByRole('listitem');
const open = (page: Page) => tray(page).getByRole('button', { name: 'Compare', exact: true });
const takeOut = (page: Page, letter: string) =>
  page.getByRole('button', { name: `Take ${letter} out of the comparison` });

/** The comparison itself, over the page. */
const dialog = (page: Page) => page.getByRole('dialog', { name: /^Comparison of \d listings?$/ });
/** What a row of it says of each listing. */
const cells = (page: Page, name: string) =>
  dialog(page)
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name, exact: true }) })
    .getByRole('cell');

async function pickRows(page: Page, ids: string[]) {
  for (const id of ids) {
    await item(page, id).hover();
    await pick(page, id).click();
  }
}

/** The letters the map draws, each with the place it is at on the page. */
function letters(page: Page) {
  return page.evaluate(async () => {
    const { map } = (window as unknown as TestWindow).__test;
    const { features } = await map.getSource('compare').getData();
    const frame = map.getContainer().getBoundingClientRect();
    return features.map(({ properties, geometry }) => {
      const { x, y } = map.project(geometry.coordinates);
      return {
        letters: properties.letters,
        inside: x > 0 && y > 0 && x < frame.width && y < frame.height,
      };
    });
  });
}

test('two rows picked are compared side by side, and Back closes it', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await expect(tray(page)).toHaveCount(0);

  // One alone is not a comparison: the bar says what is missing, and its button does nothing.
  await pickRows(page, [A]);
  await expect(pick(page, A)).toHaveAttribute('aria-pressed', 'true');
  await expect(pick(page, A)).toHaveText('A');
  await expect(picked(page)).toHaveCount(1);
  await expect(tray(page)).toContainText('Pick another listing to compare');
  await expect(open(page)).toHaveAttribute('aria-disabled', 'true');
  await open(page).click({ force: true });
  await expect(dialog(page)).toHaveCount(0);
  expect(query(page)).toEqual({});

  // The pick opens nothing, and the letter stays on the row and on the map without the pointer.
  await expect(details(page)).toHaveCount(0);
  await pickRows(page, [B]);
  await expect(picked(page)).toHaveText([/^A\$1\.377\.024/, /^B\$1\.196\.154/]);
  await count(page).hover();
  await expect(pick(page, A)).toBeVisible();
  await expect.poll(() => letters(page)).toMatchObject([{ letters: 'A' }, { letters: 'B' }]);

  await open(page).click();
  await expect(dialog(page)).toHaveAccessibleName('Comparison of 2 listings');
  await expect(page).toHaveURL(new RegExp(`\\?cmp=${A},${B}$`));
  await expect(cells(page, 'Price per month')).toHaveText([
    /^\$1\.377\.024.*UF 30,00 \+ \$133\.000$/,
    /^\$1\.196\.154.*UF 26,00 \+ \$118\.000.*Lowest$/,
  ]);
  await expect(cells(page, 'Price per m²')).toHaveText([
    /^\$21\.516\/m²$/,
    /^\$17\.336\/m²Lowest$/,
  ]);
  await expect(cells(page, 'Area')).toHaveText(['64 m²', '69 m²Largest']);
  await expect(cells(page, 'Location')).toHaveText([/^Google Maps/, /^13,5 km from AGoogle Maps/]);
  // The figures that are the same in both have no best one.
  await expect(cells(page, 'Bedrooms')).toHaveText(['2', '2']);

  // A reload shows it again; Back closes it, with the picks as they were.
  await page.reload();
  await whenIdle(page);
  await expect(dialog(page)).toHaveAccessibleName('Comparison of 2 listings');
  await page.goBack();
  await expect(dialog(page)).toHaveCount(0);
  await expect(open(page)).toBeFocused();
  await expect(picked(page)).toHaveCount(2);
  expect(query(page)).toEqual({});
  expect(errors).toEqual([]);
});

test('the specifications that tell the listings apart have a row each, and a page that fails can be asked again', async ({
  page,
}) => {
  await openApp(page);
  // The page of A is there already, so the one that fails is B's.
  await row(page, A).click();
  await whenIdle(page);
  await page.goBack();
  await pickRows(page, [A, B]);
  await page.evaluate(() => (window as unknown as TestWindow).__test.failNextPage());
  await open(page).click();
  await expect(dialog(page).getByRole('alert')).toHaveText(
    /^Those of B could not be loaded\. Retry/,
  );
  await dialog(page).getByRole('button', { name: 'Retry' }).click();
  await expect(dialog(page).getByRole('alert')).toHaveCount(0);

  await expect(cells(page, 'Estacionamientos')).toHaveText(['1', '2']);
  await expect(cells(page, 'Orientación')).toHaveText(['Norponiente', 'Surponiente']);
  await expect(cells(page, 'The same in all')).toHaveText(['Admite mascotas: Sí']);
  // What the comparison says in rows of its own is not said twice.
  await expect(cells(page, 'Dormitorios')).toHaveCount(0);
});

test('four listings fit, and a fifth one is not taken', async ({ page }) => {
  await openApp(page);
  const ids = await sidePanel(page)
    .locator('[data-row]')
    .evaluateAll((items) => items.slice(0, 5).map((each) => each.getAttribute('data-row') ?? ''));
  await pickRows(page, ids);
  await expect(message(page, 'Up to 4 listings can be compared')).toBeVisible();
  await expect(picked(page)).toHaveCount(4);
  const [, second = '', , , fifth = ''] = ids;
  await expect(pick(page, fifth)).toHaveAttribute('aria-pressed', 'false');

  // The message leaves the bar in sight.
  const bar = await tray(page).boundingBox();
  await expect
    .poll(async () => {
      const toast = await message(page, 'Up to 4 listings').boundingBox();
      return (toast?.y ?? 0) + (toast?.height ?? 0);
    })
    .toBeLessThanOrEqual(bar?.y ?? 0);

  // With one taken out on its row there is room again; the letters close up.
  await pick(page, second).click();
  await expect(picked(page)).toHaveCount(3);
  await pickRows(page, [fifth]);
  await expect(pick(page, fifth)).toHaveText('D');
  await expect(pick(page, ids[2] ?? '')).toHaveText('B');
});

test('a listing is picked in its panel, and stays picked when Back closes it', async ({ page }) => {
  await openApp(page);
  await row(page, A).click();
  const add = details(page).getByRole('button', { name: 'Compare' });
  await add.click();
  await expect(add).toHaveAttribute('aria-pressed', 'true');
  await details(page).getByRole('button', { name: 'Next listing' }).click();
  await details(page).getByRole('button', { name: 'Compare' }).click();
  await page.goBack();
  await expect(details(page)).toHaveCount(0);
  await expect(picked(page)).toHaveCount(2);

  // The bar opens each of them, and Esc closes the comparison alone, not what is open under it.
  await picked(page).first().getByRole('button').first().click();
  await expect.poll(() => query(page)).toEqual({ id: A });
  await open(page).click();
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(details(page)).toBeVisible();
  await expect.poll(() => query(page)).toEqual({ id: A });
});

test('a row of the table is picked without opening it', async ({ page }) => {
  await openApp(page, '/?v=table');
  const table = page.getByRole('region', { name: 'Table of listings' });
  for (const id of [A, B]) {
    const line = table.locator(`[data-row="${id}"]`);
    await line.hover();
    await line.getByRole('button', { name: 'Compare' }).click();
  }
  await expect(picked(page)).toHaveCount(2);
  expect(query(page)).toEqual({ v: 'table' });
  await open(page).click();
  await expect(dialog(page)).toHaveAccessibleName('Comparison of 2 listings');
  await expect(page).toHaveURL(new RegExp(`v=table&cmp=${A},${B}$`));
});

test('a listing taken out hands its place and the focus on, in the comparison and in the bar', async ({
  page,
}) => {
  await openApp(page, `/?cmp=${A},${B},${C}`);
  await expect(dialog(page)).toHaveAccessibleName('Comparison of 3 listings');
  await takeOut(page, 'B').click();
  await expect(dialog(page)).toHaveAccessibleName('Comparison of 2 listings');
  await expect(page).toHaveURL(new RegExp(`\\?cmp=${A},${C}$`));
  await expect(takeOut(page, 'B')).toBeFocused();
  await expect(dialog(page).getByRole('columnheader')).toHaveText([
    /^A2 bedroom apartment in Lo Barnechea$/,
    /^B1 bedroom apartment in Providencia$/,
  ]);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(open(page)).toBeFocused();

  await takeOut(page, 'A').click();
  await expect(picked(page)).toHaveCount(1);
  await expect(takeOut(page, 'A')).toBeFocused();
  await expect(pick(page, C)).toHaveText('A');
  await takeOut(page, 'A').click();
  await expect(tray(page)).toHaveCount(0);
  await expect(count(page)).toBeFocused();

  // Clear takes all of them out at once.
  await pickRows(page, [A, B]);
  await tray(page).getByRole('button', { name: 'Clear the comparison' }).click();
  await expect(tray(page)).toHaveCount(0);
  await expect(count(page)).toBeFocused();
  await expect(pick(page, A)).toHaveAttribute('aria-pressed', 'false');

  // The last one taken out in the comparison closes it.
  await pickRows(page, [A, B]);
  await open(page).click();
  await takeOut(page, 'B').click();
  await expect(dialog(page)).toHaveAccessibleName('Comparison of 1 listing');
  await takeOut(page, 'A').click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(tray(page)).toHaveCount(0);
  await expect(count(page)).toBeFocused();
  await expect.poll(() => query(page)).toEqual({});
});

test('from the comparison to one of its listings, and to all of them on the map', async ({
  page,
}) => {
  await openApp(page);
  await pickRows(page, [B, C]);
  await open(page).click();
  await dialog(page).getByRole('button', { name: 'Details' }).nth(1).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(details(page)).toBeVisible();
  await expect.poll(() => query(page)).toEqual({ id: C });
  await details(page).getByRole('button', { name: 'Close' }).click();
  await expect.poll(() => query(page)).toEqual({});

  // Both are in Providencia: the map comes closer, with the two in sight.
  const zoom = () => page.evaluate(() => (window as unknown as TestWindow).__test.map.getZoom());
  const before = await zoom();
  await open(page).click();
  await dialog(page).getByRole('button', { name: 'Show on the map' }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect.poll(zoom).toBeGreaterThan(before + 1);
  await whenIdle(page);
  expect(await letters(page)).toEqual([
    { letters: 'A', inside: true },
    { letters: 'B', inside: true },
  ]);
});

test('rents and sales are picked apart', async ({ page }) => {
  await openApp(page);
  await pickRows(page, [A, B]);
  await chooseMode(page, 'Sale');
  await whenIdle(page);
  await expect(tray(page)).toHaveCount(0);
  const first = sidePanel(page)
    .getByRole('listitem')
    .filter({ has: page.locator('[data-row]') });
  await first.first().hover();
  await first.first().getByRole('button', { name: 'Compare' }).click();
  await expect(picked(page)).toHaveText([/^AUF /]);
  await chooseMode(page, 'Rent');
  await whenIdle(page);
  await expect(picked(page)).toHaveText([/^A\$1\.377\.024/, /^B\$1\.196\.154/]);

  // A change of mode with Back leaves no comparison of the other mode open.
  await page.goBack();
  await expect.poll(() => query(page)).toEqual({ op: 'sale' });
  await expect(picked(page)).toHaveCount(1);
});

test('an address with too many listings, one twice and one that is not there', async ({ page }) => {
  const errors = collectErrors(page);
  // MOCK000071 is a favourite the portal no longer lists; NADA1 was never there.
  await openApp(page, `/?cmp=${A},${A},MOCK000071,NADA1,${B},${C}`);
  await expect(dialog(page)).toHaveAccessibleName('Comparison of 4 listings');
  await expect(cells(page, 'Listing')).toHaveText([
    /On the portal/,
    /^Not seen since/,
    'Listing NADA1 is not among the active listings for rent.',
    /On the portal/,
  ]);
  await expect(cells(page, 'Bedrooms')).toHaveText(['2', '3', '—', '2']);
  await expect(dialog(page)).toContainText('The page of B, C was not read yet.');
  await page.keyboard.press('Escape');
  await expect(picked(page)).toHaveCount(4);
  await expect(picked(page).nth(2)).toHaveText(/^CNADA1Not listed$/);
  expect(errors).toEqual([]);
});

test('what the keyboard reaches is not under the heads that stay in sight', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 500 });
  await openApp(page, `/?cmp=${A},MOCK000195,${B},${C}`);
  const box = dialog(page).getByRole('table').locator('..');
  const head = dialog(page).getByRole('columnheader').first();
  const name = dialog(page).getByRole('rowheader', { name: 'Location' });
  // From the far end of it, to the first listing: the box comes back, up and to the left.
  await box.evaluate((element) => element.scrollTo(9999, 9999));
  for (const control of [
    dialog(page).getByRole('link', { name: /^Google Maps/ }),
    dialog(page).getByRole('button', { name: 'Details' }),
  ]) {
    await control.first().focus();
    const place = await control.first().boundingBox();
    const over = await head.boundingBox();
    const before = await name.boundingBox();
    expect(place?.y).toBeGreaterThanOrEqual((over?.y ?? 0) + (over?.height ?? 0));
    expect(place?.x).toBeGreaterThanOrEqual((before?.x ?? 0) + (before?.width ?? 0));
  }
});

test('the total area is the one the page states, where the card has none', async ({ page }) => {
  // As nearly every real listing: the rows of the results come without it.
  await openApp(page, '/?op=sale&cmp=SALE100025');
  await expect(cells(page, 'Total area')).toHaveText(['96 m²']);
  await dialog(page).getByRole('button', { name: 'Details' }).click();
  const fact = details(page).locator('dl > div').filter({ hasText: 'Total area' });
  await expect(fact).toHaveText('Total area96 m²');
});
