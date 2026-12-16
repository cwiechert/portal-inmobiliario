import { readFile } from 'node:fs/promises';
import {
  chooseMode,
  collectErrors,
  count,
  expect,
  jumpTo,
  type Locator,
  openAccount,
  openApp,
  type Page,
  query,
  returnToTab,
  rowIds,
  rowsInSight,
  sidePanel,
  signIn,
  type TestWindow,
  test,
  whenIdle,
} from './helpers.ts';

// The marks of the signed-in user: a favourite or a discarded listing, and a note. Mock mode:
// the account starts with three favourites the portal no longer lists (MOCK000071, MOCK000130
// with a note, MOCK000189), none of them among the 1,180 active listings. The marks are kept in
// the tab's session storage: a reload reads them again, and every test starts from those three.

const NEWEST = 'MOCK000118'; // the first of the results, alone at its location
const SECOND = 'MOCK000195';
const KEPT = ['MOCK000071', 'MOCK000130', 'MOCK000189'];
const ALL = '1.177 homes for rent of 1.180 active listings';

const bar = (page: Page) => page.getByRole('search', { name: 'Filters' });
const details = (page: Page) => page.getByRole('region', { name: 'Listing details' });
const row = (page: Page, id: string) => sidePanel(page).locator(`[data-row="${id}"]`);
/** A row of the list together with the buttons next to it. */
const item = (page: Page, id: string) =>
  sidePanel(page)
    .getByRole('listitem')
    .filter({ has: page.locator(`[data-row="${id}"]`) });
const star = (page: Page, id: string) => item(page, id).getByRole('button', { name: 'Favourite' });
const discard = (page: Page, id: string) => item(page, id).getByRole('button', { name: 'Discard' });
/** A message that comes up at the bottom of the screen. */
const message = (page: Page, text: string) =>
  page.locator('[data-sonner-toast]').filter({ hasText: text });
const tableOf = (page: Page) => page.getByRole('region', { name: 'Table of listings' });
const building = (page: Page) => page.getByRole('region', { name: 'Listings at this location' });
const BUILDING_KEY = '-33.425876,-70.614559'; // 18 listings

async function chooseMine(page: Page, option: string) {
  await bar(page).getByRole('combobox', { name: 'My marks' }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

/** How many locations the map holds. */
const features = (page: Page) =>
  page.evaluate(() => (window as unknown as TestWindow).__test.featureCount());

/** The keys of the locations the map holds that carry `property` (`fav` or `muted`). */
const locationsWith = (page: Page, property: 'fav' | 'muted') =>
  page.evaluate(async (name) => {
    const { map } = (window as unknown as TestWindow).__test;
    const data = await map.getSource('locations').getData();
    return data.features
      .filter((feature) => feature.properties[name] === true)
      .map((feature) => String(feature.properties.key));
  }, property);

async function reload(page: Page) {
  // A write still on its way would be lost with the page.
  await whenIdle(page);
  await page.reload();
  await whenIdle(page);
}

const failNextWrite = (page: Page) =>
  page.evaluate(() => (window as unknown as TestWindow).__test.failNextWrite());

/** The middle of what a locator finds, for the mouse or a finger. */
async function middle(target: Locator) {
  const box = await target.boundingBox();
  if (!box) {
    throw new Error('Nothing to point at');
  }
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * A finger on the screen of a computer, which has a mouse as well: a real touch, not the
 * emulated phone, so the rows still have their hover.
 */
async function touch(page: Page, point: { x: number; y: number }) {
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await session.detach();
}

test('a favourite shows at once, is there after a reload, and is found under Favourites', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page);
  await expect(count(page)).toHaveText(ALL);
  expect(await locationsWith(page, 'fav')).toEqual([]);

  // The two buttons of a row show while the pointer is on it.
  await expect(star(page, NEWEST)).toHaveCSS('opacity', '0');
  await item(page, NEWEST).hover();
  await expect(star(page, NEWEST)).toHaveCSS('opacity', '1');
  await expect(discard(page, NEWEST)).toHaveCSS('opacity', '1');
  await star(page, NEWEST).click();
  await expect(star(page, NEWEST)).toHaveAttribute('aria-pressed', 'true');
  // The button is next to the row, not in it: the listing did not open.
  expect(query(page)).toEqual({});
  await expect(details(page)).toHaveCount(0);

  // A pressed button stays in sight when the pointer has gone; the other one does not.
  await page.mouse.move(5, 5);
  await expect(star(page, NEWEST)).toHaveCSS('opacity', '1');
  await expect(discard(page, NEWEST)).toHaveCSS('opacity', '0');
  // Its location has the ring of a favourite on the map.
  await expect.poll(() => locationsWith(page, 'fav')).toEqual(['-33.351841,-70.518635']);
  // The count is the same: a favourite is still one of the listings.
  await expect(count(page)).toHaveText(ALL);

  await reload(page);
  await expect(star(page, NEWEST)).toHaveAttribute('aria-pressed', 'true');

  // The view of the favourites: this one and the three that are no longer listed.
  await chooseMine(page, 'Favourites');
  await expect.poll(() => query(page)).toEqual({ mine: 'fav' });
  await expect(count(page)).toHaveText('4 favourites');
  expect((await rowIds(page)).sort()).toEqual([...KEPT, NEWEST].sort());
  await expect(bar(page).getByRole('combobox', { name: 'My marks' })).toHaveText('Favourites');

  // Released here, it leaves the view, and for a moment it can be brought back.
  await star(page, NEWEST).click();
  await expect(count(page)).toHaveText('3 favourites');
  await expect(row(page, NEWEST)).toHaveCount(0);
  const left = message(page, 'Listing removed from this view.');
  await left.getByRole('button', { name: 'Undo' }).click();
  await expect(count(page)).toHaveText('4 favourites');
  await expect(star(page, NEWEST)).toHaveAttribute('aria-pressed', 'true');
  await expect(left).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a change that cannot be saved is taken back and said, and Retry saves it', async ({
  page,
}) => {
  await openApp(page);
  await item(page, NEWEST).hover();
  // What the star says from here on: pressed at once, and released when the write fails.
  await star(page, NEWEST).evaluate((button) => {
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    new MutationObserver(() => seen.push(button.getAttribute('aria-pressed') ?? '')).observe(
      button,
      { attributes: true, attributeFilter: ['aria-pressed'] },
    );
  });
  await page.evaluate(() => (window as unknown as TestWindow).__test.failNextWrite());
  await star(page, NEWEST).click();

  const notSaved = message(page, 'The change could not be saved.');
  await expect(notSaved).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([
    'true',
    'false',
  ]);
  await expect(star(page, NEWEST)).toHaveAttribute('aria-pressed', 'false');

  await notSaved.getByRole('button', { name: 'Retry' }).click();
  await expect(star(page, NEWEST)).toHaveAttribute('aria-pressed', 'true');
  await expect(notSaved).toHaveCount(0);
  await reload(page);
  await expect(star(page, NEWEST)).toHaveAttribute('aria-pressed', 'true');
});

test('a note is saved a moment after the typing stops, and a change of the status keeps it', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page, `/?id=${SECOND}`);
  const note = details(page).getByRole('textbox', { name: 'Note' });
  const favourite = details(page).getByRole('button', { name: 'Favourite' });
  await expect(note).toHaveValue('');
  await expect(favourite).toHaveAttribute('aria-pressed', 'false');

  // No button to save it: the line above the field says how it goes.
  await note.fill('Bright, third floor');
  await expect(details(page).getByText('Saving…')).toBeVisible();
  await expect(details(page).getByText('Saved', { exact: true })).toBeVisible();

  // The status is another field of the same row: neither write undoes the other.
  await favourite.click();
  await expect(favourite).toHaveAttribute('aria-pressed', 'true');
  await reload(page);
  await expect(note).toHaveValue('Bright, third floor');
  await expect(favourite).toHaveAttribute('aria-pressed', 'true');
  await favourite.click();
  await expect(favourite).toHaveAttribute('aria-pressed', 'false');

  // What was typed is saved when the panel goes, without waiting for the pause. Next keeps the
  // panel: the note of one listing does not show on the other.
  await note.fill('Bright, third floor. Ask about the parking');
  await details(page).getByRole('button', { name: 'Next listing' }).click();
  await expect(details(page)).toContainText('3 of 1.177');
  await expect(note).toHaveValue('');
  await details(page).getByRole('button', { name: 'Previous listing' }).click();
  await expect(note).toHaveValue('Bright, third floor. Ask about the parking');
  await details(page).getByRole('button', { name: 'Close' }).click();
  await expect(item(page, SECOND)).toContainText('Has a note');
  await expect(item(page, NEWEST)).not.toContainText('Has a note');

  // The view of the notes: this one, and the favourite with a note that is no longer listed.
  await chooseMine(page, 'With a note');
  await expect(count(page)).toHaveText('2 listings with a note');
  expect((await rowIds(page)).sort()).toEqual(['MOCK000130', SECOND]);

  // An emptied note is no note.
  await row(page, SECOND).click();
  await note.fill('   ');
  await details(page).getByRole('button', { name: 'Close' }).click();
  await expect(count(page)).toHaveText('1 listing with a note');
  expect(await rowIds(page)).toEqual(['MOCK000130']);
  expect(errors).toEqual([]);
});

test('a note that cannot be saved keeps its text and says so', async ({ page }) => {
  await openApp(page, `/?id=${SECOND}`);
  const note = details(page).getByRole('textbox', { name: 'Note' });
  await page.evaluate(() => (window as unknown as TestWindow).__test.failNextWrite());
  await note.fill('Third floor, no lift');
  // The field is left: the save that fails is this one, and "Retry" is pressed with the field
  // already out of the focus (a press that takes the focus away would save by itself).
  await note.blur();

  await expect(details(page).getByText('Not saved')).toBeVisible();
  await expect(message(page, 'The note could not be saved.')).toBeVisible();
  await expect(note).toHaveValue('Third floor, no lift');

  await details(page).getByRole('button', { name: 'Retry' }).click();
  await expect(details(page).getByText('Saved', { exact: true })).toBeVisible();
  await expect(message(page, 'The note could not be saved.')).toHaveCount(0);

  // "Retry" of the message saves it as well, and the line above the field says so.
  await page.evaluate(() => (window as unknown as TestWindow).__test.failNextWrite());
  await note.fill('Third floor, no lift. Noisy street');
  await note.blur();
  await expect(details(page).getByText('Not saved')).toBeVisible();
  await message(page, 'The note could not be saved.')
    .getByRole('button', { name: 'Retry' })
    .click();
  await expect(details(page).getByText('Saved', { exact: true })).toBeVisible();
  await expect(details(page).getByRole('button', { name: 'Retry' })).toHaveCount(0);
  await reload(page);
  await expect(note).toHaveValue('Third floor, no lift. Noisy street');
});

test('a discarded listing leaves the list and the map, and Undo brings it back', async ({
  page,
}) => {
  await openApp(page);
  await expect(count(page)).toHaveText(ALL);
  expect(await features(page)).toBe(1129);

  await item(page, NEWEST).hover();
  await discard(page, NEWEST).click();
  await expect(count(page)).toHaveText('1.176 homes for rent of 1.180 active listings');
  await expect(row(page, NEWEST)).toHaveCount(0);
  await expect.poll(() => features(page)).toBe(1128);
  await expect(sidePanel(page).getByText('1 discarded hidden')).toBeVisible();

  const discarded = message(page, 'Listing discarded.');
  await discarded.getByRole('button', { name: 'Undo' }).click();
  await expect(count(page)).toHaveText(ALL);
  expect((await rowIds(page))[0]).toBe(NEWEST);
  await expect(sidePanel(page).getByText('discarded hidden')).toBeHidden();
  await expect.poll(() => features(page)).toBe(1129);

  // With the keyboard: Tab goes from the row to its two buttons, and the row that leaves hands
  // the focus to the next one.
  await row(page, NEWEST).focus();
  await page.keyboard.press('Tab');
  await expect(star(page, NEWEST)).toBeFocused();
  await expect(star(page, NEWEST)).toHaveCSS('opacity', '1');
  await page.keyboard.press('Tab');
  await expect(discard(page, NEWEST)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(row(page, NEWEST)).toHaveCount(0);
  await expect(row(page, SECOND)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(star(page, SECOND)).toBeFocused();
  // No other row has its buttons in the Tab order: one row, its two marks and its Compare.
  await expect(sidePanel(page).locator('[data-rows] button[tabindex="0"]')).toHaveCount(4);
});

test('a listing discarded from its panel closes it, and is found again under Discarded', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page);
  await row(page, NEWEST).click();
  await expect.poll(() => query(page)).toEqual({ id: NEWEST });
  await details(page).getByRole('button', { name: 'Discard' }).click();

  // The panel showed a listing that is no longer among the results: it closes on the list.
  await expect.poll(() => query(page)).toEqual({});
  await expect(details(page)).toHaveCount(0);
  await expect(count(page)).toHaveText('1.176 homes for rent of 1.180 active listings');
  await expect(row(page, NEWEST)).toHaveCount(0);
  await expect(sidePanel(page).locator('[data-row]:focus')).toHaveCount(1);
  await expect(message(page, 'Listing discarded.')).toBeVisible();

  // "Show" goes away with the view it leaves: the count, which now says it, takes the focus.
  await sidePanel(page).getByRole('button', { name: 'Show the discarded listings' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => query(page)).toEqual({ mine: 'discarded' });
  await expect(count(page)).toHaveText('1 discarded listing');
  await expect(count(page)).toBeFocused();
  expect(await rowIds(page)).toEqual([NEWEST]);
  await expect(discard(page, NEWEST)).toHaveAttribute('aria-pressed', 'true');
  await expect(discard(page, NEWEST)).toHaveCSS('opacity', '1');

  // "Everything" holds it too, among the listed ones and the three kept ones.
  await chooseMine(page, 'Everything');
  await expect(count(page)).toHaveText('1.180 listings of 1.183');
  expect((await rowIds(page))[0]).toBe(NEWEST);

  // Opened while it is discarded, its panel stays open when the mark is taken away.
  await chooseMine(page, 'Discarded');
  await row(page, NEWEST).click();
  const pressed = details(page).getByRole('button', { name: 'Discard' });
  await expect(pressed).toHaveAttribute('aria-pressed', 'true');
  await pressed.click();
  await expect(pressed).toHaveAttribute('aria-pressed', 'false');
  await details(page).getByRole('button', { name: 'Close' }).click();
  await expect(sidePanel(page)).toContainText('No listing for rent is discarded.');
  expect(errors).toEqual([]);
});

test('a favourite the portal no longer lists stays under Favourites, with its note and in grey on the map', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page, '/?mine=fav');
  await expect(count(page)).toHaveText('3 favourites');
  expect((await rowIds(page)).sort()).toEqual(KEPT);
  for (const id of KEPT) {
    await expect(item(page, id)).toContainText('Not seen since');
  }
  // Each is alone at its location, drawn in grey with the ring of a favourite.
  expect(await features(page)).toBe(3);
  expect(await locationsWith(page, 'muted')).toHaveLength(3);
  expect(await locationsWith(page, 'fav')).toHaveLength(3);

  await row(page, 'MOCK000130').click();
  await expect(details(page)).toContainText('Not seen since');
  await expect(details(page).getByRole('textbox', { name: 'Note' })).toHaveValue(
    'Ask whether it is still free',
  );
  await expect(details(page).getByRole('button', { name: 'Favourite' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await details(page).getByRole('button', { name: 'Close' }).click();

  // Its star released, it is in no view any more: "Undo" is the way back.
  await star(page, 'MOCK000071').click();
  await expect(count(page)).toHaveText('2 favourites');
  await expect(row(page, 'MOCK000071')).toHaveCount(0);
  await message(page, 'Listing removed from this view.')
    .getByRole('button', { name: 'Undo' })
    .click();
  await expect(count(page)).toHaveText('3 favourites');
  await expect(item(page, 'MOCK000071')).toContainText('Not seen since');
  await expect(star(page, 'MOCK000071')).toHaveAttribute('aria-pressed', 'true');
  await whenIdle(page);

  // The everyday view holds none of them; "Everything" adds them to the listed ones.
  await page.goto('/');
  await whenIdle(page);
  await expect(count(page)).toHaveText(ALL);
  expect(await locationsWith(page, 'muted')).toEqual([]);
  await chooseMine(page, 'Everything');
  await expect(count(page)).toHaveText('1.180 listings of 1.183');
  expect(errors).toEqual([]);
});

test('the marks are exported as a CSV file', async ({ page }) => {
  await openApp(page);
  await item(page, NEWEST).hover();
  await discard(page, NEWEST).click();
  await expect(row(page, NEWEST)).toHaveCount(0);

  const download = page.waitForEvent('download');
  await (await openAccount(page)).getByRole('button', { name: 'Export my marks' }).click();
  const file = await download;
  // The date is the pipeline's "today", not the browser's.
  expect(file.suggestedFilename()).toBe('properties-marks-2026-12-04.csv');
  const text = await readFile(await file.path(), 'utf8');
  // The mark in front tells Excel the file is UTF-8; the lines end as CSV asks.
  expect(text.split('\r\n')).toEqual([
    '﻿listing_id,status,note,title,url,listed,operation,property_type',
    'MOCK000071,favorite,,3 bedroom apartment in Providencia,https://example.com/listings/MOCK000071,no,rent,apartment',
    'MOCK000118,discarded,,2 bedroom apartment in Lo Barnechea,https://example.com/listings/MOCK000118,yes,rent,apartment',
    'MOCK000130,favorite,Ask whether it is still free,2 bedroom apartment in Lo Barnechea,https://example.com/listings/MOCK000130,no,rent,apartment',
    'MOCK000189,favorite,,1 bedroom apartment in Providencia,https://example.com/listings/MOCK000189,no,rent,apartment',
    '',
  ]);
});

test('the file comes also when the menu of its button closes before it is ready', async ({
  page,
}) => {
  await openApp(page);
  const download = page.waitForEvent('download');
  const menu = await openAccount(page);
  await menu.getByRole('button', { name: 'Export my marks' }).click();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  expect((await download).suggestedFilename()).toBe('properties-marks-2026-12-04.csv');

  // Nor is the message of one that fails lost with the menu.
  await page.evaluate(() => (window as unknown as TestWindow).__test.failNextListings());
  await (await openAccount(page)).getByRole('button', { name: 'Export my marks' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-sonner-toast]')).toContainText(
    'The marks could not be exported.',
  );
});

test('marks that cannot be exported say so at once, also without a connection', async ({
  context,
  page,
}) => {
  await openApp(page);
  const saved: string[] = [];
  page.on('download', (file) => saved.push(file.suggestedFilename()));
  await context.setOffline(true);
  await page.evaluate(() => (window as unknown as TestWindow).__test.failNextListings());
  const button = (await openAccount(page)).getByRole('button', { name: 'Export my marks' });
  await button.click();
  await expect(page.locator('[data-sonner-toast]')).toContainText(
    'The marks could not be exported. No connection to the server.',
  );
  await expect(button).toHaveAttribute('aria-disabled', 'false');
  // The press was answered: no file comes later by itself.
  await context.setOffline(false);
  await whenIdle(page);
  expect(saved).toEqual([]);
});

test('each mode has its own favourites, and the file holds the marks of both', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page, '/?op=sale');
  const SALE = 'SALE100030'; // the first of the sales
  await item(page, SALE).hover();
  await star(page, SALE).click();
  await whenIdle(page);
  await chooseMine(page, 'Favourites');
  await expect(count(page)).toHaveText('1 favourite');
  expect(await rowIds(page)).toEqual([SALE]);

  // With the sales alone in memory: the file does not need the rents to be loaded.
  await page.reload();
  await whenIdle(page);
  const download = page.waitForEvent('download');
  await (await openAccount(page)).getByRole('button', { name: 'Export my marks' }).click();
  const text = await readFile(await (await download).path(), 'utf8');
  expect(
    text
      .split('\r\n')
      .slice(1, -1)
      .map((line) => line.split(',').slice(-3).join()),
  ).toEqual(['no,rent,apartment', 'no,rent,apartment', 'no,rent,apartment', 'yes,sale,apartment']);

  await chooseMode(page, 'Rent');
  await expect(count(page)).toHaveText('3 favourites');
  expect((await rowIds(page)).sort()).toEqual(KEPT);
  expect(errors).toEqual([]);
});

test('a row of the table has the buttons of the marks, and they do not open the listing', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page, '/?v=table');
  const tableRow = tableOf(page).locator(`tr[data-row="${NEWEST}"]`);
  const favourite = tableRow.getByRole('button', { name: 'Favourite' });

  await tableRow.hover();
  await favourite.click();
  await expect(favourite).toHaveAttribute('aria-pressed', 'true');
  expect(query(page)).toEqual({ v: 'table' });

  // A discard takes the row away and says so above the table; Undo gives back what it was.
  await tableRow.getByRole('button', { name: 'Discard' }).click();
  await expect(tableRow).toHaveCount(0);
  await expect(tableOf(page).getByText('1 discarded hidden')).toBeVisible();
  await message(page, 'Listing discarded.').getByRole('button', { name: 'Undo' }).click();
  await expect(favourite).toHaveAttribute('aria-pressed', 'true');
  await expect(tableOf(page).getByText('discarded hidden')).toBeHidden();

  // With the keyboard: Enter on a button presses it, and does not open the row it is in.
  await tableRow.focus();
  await page.keyboard.press('Tab');
  await expect(favourite).toBeFocused();
  // Only the buttons of that row are in the Tab order, as the row itself is the only row.
  await expect(tableOf(page).locator('[data-rows] button[tabindex="0"]')).toHaveCount(3);
  await page.keyboard.press('Enter');
  await expect(favourite).toHaveAttribute('aria-pressed', 'false');
  expect(query(page)).toEqual({ v: 'table' });
  expect(errors).toEqual([]);
});

test('a mark, and a return to the tab, leave the list where the reader was', async ({ page }) => {
  await openApp(page);
  const box = sidePanel(page).locator('[data-rows]');
  const top = () => box.evaluate((element) => element.scrollTop);
  await box.evaluate((element) => element.scrollTo({ top: 3000 }));
  const [, id] = await rowsInSight(box);
  if (id === undefined) {
    throw new Error('No row in sight');
  }

  await item(page, id).hover();
  const before = await top();
  expect(before).toBeGreaterThan(2000);
  await star(page, id).click();
  await expect(star(page, id)).toHaveAttribute('aria-pressed', 'true');
  await whenIdle(page);
  expect(await top()).toBe(before);

  // The marks read again are the same ones: nothing moves.
  await returnToTab(page);
  await expect(star(page, id)).toHaveAttribute('aria-pressed', 'true');
  expect(await top()).toBe(before);

  // A discard takes the row away and nothing else: the rows after it move up by one.
  await discard(page, id).click();
  await expect(row(page, id)).toHaveCount(0);
  await whenIdle(page);
  expect(await top()).toBe(before);
});

test('marks that cannot be read again leave the screen as it is', async ({ page }) => {
  await openApp(page, `/?id=${SECOND}`);
  const favourite = details(page).getByRole('button', { name: 'Favourite' });
  await favourite.click();
  await expect(favourite).toHaveAttribute('aria-pressed', 'true');
  await whenIdle(page);

  // The window gets the focus back. The reading fails, and so does the one more try it gets
  // a second later: the mock counts the two down.
  await page.evaluate(() => {
    (window as unknown as TestWindow).__test.failNextRead();
    window.dispatchEvent(new Event('visibilitychange'));
  });
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem('pi:mock-fail-reads')), {
      timeout: 10_000,
    })
    .toBeNull();
  await page.waitForTimeout(300); // whatever a failed reading does to the screen is done
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(details(page)).toBeVisible();
  await expect(favourite).toHaveAttribute('aria-pressed', 'true');
  await expect(row(page, NEWEST)).toHaveCount(1);

  // The marks read before are still the ones to change, and the next reading works.
  await favourite.click();
  await expect(favourite).toHaveAttribute('aria-pressed', 'false');
  await whenIdle(page);
  await returnToTab(page);
  await expect(details(page)).toBeVisible();
  await expect(favourite).toHaveAttribute('aria-pressed', 'false');
});

test('a listing discarded in a panel that no row opened leaves the keyboard on the row after it', async ({
  page,
}) => {
  await openApp(page);
  const [, , third, fourth, fifth, sixth] = await rowIds(page);
  if (!third || !fourth || !fifth || !sixth) {
    throw new Error('The list has no six rows');
  }

  // Opened from the address: nothing in the history to go back to.
  await page.goto(`/?id=${third}`);
  await whenIdle(page);
  await details(page).getByRole('button', { name: 'Discard' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => query(page)).toEqual({});
  await expect(details(page)).toHaveCount(0);
  await expect(row(page, third)).toHaveCount(0);
  // Not on the first row of the list: on the one that is now where the discarded one was.
  await expect(row(page, fourth)).toBeFocused();
  await whenIdle(page);

  // In the table view the same, on the row of the table.
  await page.goto(`/?v=table&id=${fifth}`);
  await whenIdle(page);
  await details(page).getByRole('button', { name: 'Discard' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => query(page)).toEqual({ v: 'table' });
  await expect(tableOf(page).locator(`tr[data-row="${fifth}"]`)).toHaveCount(0);
  await expect(tableOf(page).locator(`tr[data-row="${sixth}"]`)).toBeFocused();
});

test("a listing discarded from its building's list returns to that list, on the row that took its place", async ({
  page,
}) => {
  await openApp(page, `/?loc=${BUILDING_KEY}`);
  const members = building(page).locator('[data-row]');
  await expect(members).toHaveCount(18);
  const ids = await members.evaluateAll((items) =>
    items.map((item) => item.getAttribute('data-row') ?? ''),
  );
  const [third, fourth] = [ids[2] ?? '', ids[3] ?? ''];

  await members.nth(2).click();
  await expect.poll(() => query(page)).toEqual({ loc: BUILDING_KEY, id: third });
  await details(page).getByRole('button', { name: 'Discard' }).focus();
  await page.keyboard.press('Enter');

  await expect.poll(() => query(page)).toEqual({ loc: BUILDING_KEY });
  await expect(building(page).getByRole('heading', { level: 2 })).toHaveText(
    '17 listings at this location',
  );
  await expect(members.nth(2)).toHaveAttribute('data-row', fourth);
  await expect(members.nth(2)).toBeFocused();
  await expect(message(page, 'Listing discarded.')).toBeVisible();
});

test('the last row of a view leaves by the keyboard, and the count takes the focus', async ({
  page,
}) => {
  await openApp(page);
  await item(page, NEWEST).hover();
  await discard(page, NEWEST).click();
  await expect(row(page, NEWEST)).toHaveCount(0);
  await whenIdle(page);
  await page.goto('/?mine=discarded');
  await whenIdle(page);
  await expect(count(page)).toHaveText('1 discarded listing');

  // Taken out of the discarded ones, it is in this view no more.
  await row(page, NEWEST).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(discard(page, NEWEST)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(sidePanel(page)).toContainText('No listing for rent is discarded.');
  await expect(count(page)).toBeFocused();
  // It can be put back for a moment.
  await message(page, 'Listing removed from this view.')
    .getByRole('button', { name: 'Undo' })
    .click();
  await expect(count(page)).toHaveText('1 discarded listing');
  expect(await rowIds(page)).toEqual([NEWEST]);
});

test('Undo stays when an earlier change of the same listing could not be saved', async ({
  page,
}) => {
  await openApp(page);
  await page.evaluate(() => (window as unknown as TestWindow).__test.failNextWrite());
  // The star, and before its write is answered, the discard: the first fails, the second is
  // saved after it.
  await item(page, NEWEST).evaluate((element) => {
    for (const button of element.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')) {
      button.click();
    }
  });
  await expect(row(page, NEWEST)).toHaveCount(0);
  await whenIdle(page);
  // The discard was saved, and what the failure took back was not it.
  await expect(row(page, NEWEST)).toHaveCount(0);
  await expect(count(page)).toHaveText('1.176 homes for rent of 1.180 active listings');
  // The listing is as the last press left it: the failure before it has nothing to say, and
  // no Retry that would put the star over the discard.
  await page.waitForTimeout(300); // a message would have come up by now
  await expect(message(page, 'The change could not be saved.')).toHaveCount(0);

  await message(page, 'Listing discarded.').getByRole('button', { name: 'Undo' }).click();
  await expect(row(page, NEWEST)).toHaveCount(1);
  await expect(count(page)).toHaveText(ALL);
});

test('the messages go with the session', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => (window as unknown as TestWindow).__test.failNextWrite());
  await item(page, NEWEST).hover();
  await star(page, NEWEST).click();
  // It would stay for twelve seconds, with a button that writes.
  await expect(message(page, 'The change could not be saved.')).toBeVisible();

  await (await openAccount(page)).getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);

  // Nor does it come back with the next session.
  await signIn(page);
  await whenIdle(page);
  await expect(count(page)).toHaveText(ALL);
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
  await expect(star(page, NEWEST)).toHaveAttribute('aria-pressed', 'false');
});

test('without marks there is nothing to export, and the button can still be read', async ({
  page,
}) => {
  // An account that has marked nothing yet, as every account starts.
  await page.addInitScript(() => sessionStorage.setItem('pi:mock-user-state', '[]'));
  await openApp(page);
  const button = (await openAccount(page)).getByRole('button', { name: 'Export my marks' });
  await expect(button).toHaveAttribute('aria-disabled', 'true');

  // Its text against the panel behind it, as the browser paints the two. Fainter than a button
  // that works, and still plain to read: 3 to 1 at the least.
  const contrast = await button.evaluate((element) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const panel = element.closest('[role="dialog"]');
    if (!context || !panel) {
      return 0;
    }
    // The luminance of the colours painted one over the other.
    const luminance = (ground: string, over?: CSSStyleDeclaration) => {
      for (const [colour, opacity] of [
        [ground, '1'],
        [over?.color ?? ground, over?.opacity ?? '1'],
      ] as const) {
        context.globalAlpha = Number(opacity);
        context.fillStyle = colour;
        context.fillRect(0, 0, 1, 1);
      }
      const [red = 0, green = 0, blue = 0] = [...context.getImageData(0, 0, 1, 1).data].map(
        (value) => {
          const part = value / 255;
          return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
        },
      );
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    const behind = getComputedStyle(panel).backgroundColor;
    const text = luminance(behind, getComputedStyle(element));
    const ground = luminance(behind);
    return (Math.max(text, ground) + 0.05) / (Math.min(text, ground) + 0.05);
  });
  expect(contrast).toBeGreaterThanOrEqual(3);
});

test('a Retry that fails as well is said again, and the next one saves', async ({ page }) => {
  await openApp(page);
  await item(page, NEWEST).hover();
  const notSaved = message(page, 'The change could not be saved.');
  await failNextWrite(page);
  await star(page, NEWEST).click();
  await expect(notSaved).toBeVisible();

  // The second failure comes while the message of the first is still on its way out.
  await failNextWrite(page);
  await notSaved.getByRole('button', { name: 'Retry' }).click();
  await whenIdle(page);
  await page.waitForTimeout(400); // longer than a message takes to leave the screen
  await expect(notSaved).toHaveCount(1);
  await expect(star(page, NEWEST)).toHaveAttribute('aria-pressed', 'false');

  await notSaved.getByRole('button', { name: 'Retry' }).click();
  await expect(star(page, NEWEST)).toHaveAttribute('aria-pressed', 'true');
  await expect(notSaved).toHaveCount(0);
});

test('the Retry of a discard that could not be saved offers Undo, as the discard did', async ({
  page,
}) => {
  await openApp(page);
  await item(page, NEWEST).hover();
  const notSaved = message(page, 'The change could not be saved.');
  await failNextWrite(page);
  await discard(page, NEWEST).click();
  await expect(notSaved).toBeVisible();
  // The row is back, and there is nothing left to undo.
  await expect(row(page, NEWEST)).toHaveCount(1);
  await expect(message(page, 'Listing discarded.')).toHaveCount(0);

  await notSaved.getByRole('button', { name: 'Retry' }).click();
  await expect(row(page, NEWEST)).toHaveCount(0);
  await message(page, 'Listing discarded.').getByRole('button', { name: 'Undo' }).click();
  await expect(row(page, NEWEST)).toHaveCount(1);
  await expect(count(page)).toHaveText(ALL);
});

test('the Retry of a message about a note does not put its text over a newer one', async ({
  page,
}) => {
  await openApp(page, `/?id=${SECOND}`);
  const note = details(page).getByRole('textbox', { name: 'Note' });
  const notSaved = message(page, 'The note could not be saved.');
  await failNextWrite(page);
  await note.fill('Third floor');
  await expect(notSaved).toBeVisible();

  // More is typed, and before the pause that would save it the Retry of the message is
  // clicked. The button going down takes the focus from the field, which saves what it holds:
  // the text the message was about is the older one by then.
  await note.pressSequentially(', no lift');
  await notSaved.getByRole('button', { name: 'Retry' }).click();
  await expect(details(page).getByText('Saved', { exact: true })).toBeVisible();
  await expect(notSaved).toHaveCount(0);
  await reload(page);
  await expect(note).toHaveValue('Third floor, no lift');
});

test('the line of a note says Saved only when nothing typed still waits to be saved', async ({
  page,
}) => {
  await openApp(page, `/?id=${SECOND}`);
  const note = details(page).getByRole('textbox', { name: 'Note' });
  // The second key has to come while the save of the first is on its way, which the mock
  // answers in 150 ms. The page types it itself, 20 ms after the pause that starts that save,
  // and reads the line 300 ms later: the answer is there, and the next save is not due yet.
  await note.evaluate((field: HTMLTextAreaElement) => {
    const lines: string[] = [];
    (window as unknown as { lines: string[] }).lines = lines;
    const line = field.parentElement?.querySelector('[aria-live]');
    // React hears a change only when the value was not set through the field's own setter.
    const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
    const typeMore = () => {
      setValue?.call(field, `${field.value}b`);
      field.dispatchEvent(new Event('input', { bubbles: true }));
      setTimeout(() => lines.push(line?.textContent ?? ''), 300);
    };
    field.addEventListener('input', () => setTimeout(typeMore, 820), { once: true });
  });
  await note.pressSequentially('a');
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { lines: string[] }).lines))
    .toEqual(['Saving…']);

  await expect(details(page).getByText('Saved', { exact: true })).toBeVisible();
  await reload(page);
  await expect(note).toHaveValue('ab');
});

test('a favourite the portal dropped, marked on another device, joins the screen without building it anew', async ({
  page,
}) => {
  // No mark yet, as most accounts start: nothing is loaded besides the active listings.
  await page.addInitScript(() => sessionStorage.setItem('pi:mock-user-state', '[]'));
  await openApp(page);
  await jumpTo(page, [-70.58, -33.41], 14);
  const box = sidePanel(page).locator('[data-rows]');
  await box.evaluate((element) => element.scrollTo({ top: 3000 }));
  const top = await box.evaluate((element) => element.scrollTop);
  expect(top).toBeGreaterThan(2000);
  const canvas = await page.evaluateHandle(() =>
    (window as unknown as TestWindow).__test.map.getCanvas(),
  );
  // Whether the line of the first load comes up again.
  await page.evaluate(() => {
    const seen = { loading: false };
    (window as unknown as { seen: typeof seen }).seen = seen;
    new MutationObserver(() => {
      seen.loading ||= document.querySelector('main')?.textContent?.includes('Loading') === true;
    }).observe(document.body, { childList: true, subtree: true });
  });

  await page.evaluate(() =>
    (window as unknown as TestWindow).__test.markElsewhere({
      property_id: 'MOCK000071',
      status: 'favorite',
    }),
  );
  await returnToTab(page);
  // The listing itself is read once its mark is known.
  await page.waitForTimeout(400);
  await whenIdle(page);
  expect(await box.evaluate((element) => element.scrollTop)).toBe(top);

  await chooseMine(page, 'Favourites');
  await expect(count(page)).toHaveText('1 favourite');
  expect(await rowIds(page)).toEqual(['MOCK000071']);
  expect(await canvas.evaluate((element) => element.isConnected)).toBe(true);
  expect(
    await page.evaluate(() => (window as unknown as { seen: { loading: boolean } }).seen.loading),
  ).toBe(false);
});

test('a finger on a screen that has a mouse too opens the row, and presses no button that was out of sight', async ({
  page,
}) => {
  await openApp(page);
  const [, , third = ''] = await rowIds(page);
  // The place of a button that shows only once the row is pointed at, which a touch does too.
  await expect(discard(page, third)).toHaveCSS('opacity', '0');
  await touch(page, await middle(discard(page, third)));
  await expect.poll(() => query(page)).toEqual({ id: third });
  await expect(details(page).getByRole('button', { name: 'Discard' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);

  // The same in the table, where the buttons are inside the row.
  await page.goto('/?v=table');
  await whenIdle(page);
  const tableRow = tableOf(page).locator(`tr[data-row="${third}"]`);
  await touch(page, await middle(tableRow.getByRole('button', { name: 'Discard' })));
  await expect.poll(() => query(page)).toEqual({ v: 'table', id: third });
  await expect(tableRow).toHaveCount(1);
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
});

test.describe('on a touch screen wider than a phone', () => {
  // A tablet: no hover, so the buttons of a row never show, and the list is not the phone's.
  test.use({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true });

  test('a tap where the buttons of a row would be opens the row', async ({ page }) => {
    await openApp(page);
    const [, , third = ''] = await rowIds(page);
    const { x, y } = await middle(discard(page, third));
    await page.touchscreen.tap(x, y);
    await expect.poll(() => query(page)).toEqual({ id: third });
    await expect(details(page).getByRole('button', { name: 'Discard' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  test('a button released with a finger at the end of a list keeps no room there', async ({
    page,
  }) => {
    // A dozen discarded listings: their view scrolls, and each row shows its pressed button.
    await openApp(page);
    const discarded = (await rowIds(page)).slice(0, 12);
    await page.evaluate((ids) => {
      const marks = ids.map((id) => ({ property_id: id, status: 'discarded', note: null }));
      sessionStorage.setItem('pi:mock-user-state', JSON.stringify(marks));
    }, discarded);
    await page.goto('/?mine=discarded');
    await whenIdle(page);
    const box = sidePanel(page).locator('[data-rows]');
    await expect(box.locator('[data-row]')).toHaveCount(12);
    await box.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));
    expect(await box.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);

    const target = (await rowIds(page)).at(-3) ?? '';
    const { x, y } = await middle(discard(page, target));
    await page.touchscreen.tap(x, y);
    await expect(row(page, target)).toHaveCount(0);
    await whenIdle(page);
    // The room a mouse is left (see below) would wait for a pointer that never leaves the
    // rows: after a finger the box ends at its last row.
    const gap = await box.evaluate((element) => {
      const last = element.lastElementChild?.getBoundingClientRect().bottom ?? 0;
      return Math.round(element.getBoundingClientRect().bottom - last);
    });
    expect(gap).toBe(0);
  });
});

// The heading of the list holds two lines that come and go: the outliers left out, which the
// view without filters has, and the discarded ones. Neither may move the rows at a discard.
for (const [view, address] of [
  ['that leaves outliers out', '/'],
  ['with nothing left out', '/?beds=1'],
] as const) {
  test(`the first discard of a view ${view} leaves the rows where they are: the next press is the next row`, async ({
    page,
  }) => {
    await openApp(page, address);
    const [first = '', , third = '', fourth = ''] = await rowIds(page);
    const firstTop = async () => (await row(page, first).boundingBox())?.y;
    const before = await firstTop();
    await item(page, third).hover();
    const { x, y } = await middle(discard(page, third));
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.up();
    await expect(row(page, third)).toHaveCount(0);
    // The line that says so had its place before there was anything to say.
    await expect(sidePanel(page).getByText('1 discarded hidden')).toBeVisible();
    await whenIdle(page);
    expect(await firstTop()).toBe(before);

    // The pointer has not moved: the row that came up under it is the one this press discards.
    await expect(discard(page, fourth)).toHaveCSS('opacity', '1');
    await page.mouse.down();
    await page.mouse.up();
    await expect(row(page, fourth)).toHaveCount(0);
    await expect(sidePanel(page).getByText('2 discarded hidden')).toBeVisible();
    expect(query(page).id).toBeUndefined();
  });
}

test('the star released and pressed again in its panel leaves the keyboard on that listing', async ({
  page,
}) => {
  await openApp(page, '/?mine=fav');
  expect(await rowIds(page)).toEqual(['MOCK000189', 'MOCK000071', 'MOCK000130']);
  // The row in the Tab order, under the panel that covers the list.
  const tabStop = sidePanel(page).locator('[data-rows] [data-row][tabindex="0"]');
  await row(page, 'MOCK000071').click();
  const favourite = details(page).getByRole('button', { name: 'Favourite' });

  // Released, it leaves the favourites and its panel stays: the row after it takes its place.
  await favourite.click();
  await expect(favourite).toHaveAttribute('aria-pressed', 'false');
  await expect(tabStop).toHaveAttribute('data-row', 'MOCK000130');
  // Pressed again, it is back, and so is its place.
  await favourite.click();
  await expect(favourite).toHaveAttribute('aria-pressed', 'true');
  await expect(tabStop).toHaveAttribute('data-row', 'MOCK000071');

  await page.keyboard.press('Escape');
  await expect(row(page, 'MOCK000071')).toBeFocused();
});

test('a message keeps clear of the panel in a narrow window', async ({ page }) => {
  // 768 px: the column of the map is 348 px wide, less than a message usually is.
  await page.setViewportSize({ width: 768, height: 900 });
  await openApp(page);
  const notSaved = message(page, 'The change could not be saved.');
  await failNextWrite(page);
  await item(page, NEWEST).hover();
  await star(page, NEWEST).click();
  await expect(notSaved).toBeVisible();
  const [slip, panel] = [await notSaved.boundingBox(), await sidePanel(page).boundingBox()];
  if (!slip || !panel) {
    throw new Error('The message or the panel has no box');
  }
  expect(slip.x + slip.width).toBeLessThanOrEqual(panel.x);
  expect(slip.width).toBeGreaterThanOrEqual(280);
});

test('a message keeps clear of the buttons at the foot of the filters, where these are a sheet', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openApp(page);
  await item(page, NEWEST).hover();
  await discard(page, NEWEST).click();
  const slip = message(page, 'Listing discarded.');
  await expect(slip).toBeVisible();
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  const show = page
    .getByRole('dialog', { name: 'Filters' })
    .getByRole('button', { name: /^Show \d/ });
  // Once the sheet and the message are in their places.
  await expect
    .poll(async () => {
      const [box, button] = [await slip.boundingBox(), await show.boundingBox()];
      return box && button && button.x >= 0 ? button.y - (box.y + box.height) : -1;
    })
    .toBeGreaterThanOrEqual(0);
});

test('a message keeps clear of the bar under the map on a screen between a phone and a computer', async ({
  page,
}) => {
  // 700 px: the phone's layout, which Sonner's own does not reach (that ends at 600 px).
  await page.setViewportSize({ width: 700, height: 900 });
  await openApp(page, `/?id=${SECOND}`);
  const notSaved = message(page, 'The change could not be saved.');
  await failNextWrite(page);
  await details(page).getByRole('button', { name: 'Favourite' }).click();
  await expect(notSaved).toBeVisible();
  // Once it has come up: it slides into its place.
  await expect
    .poll(async () => {
      const [box, bar] = [
        await notSaved.boundingBox(),
        await page.locator('[data-see-list]').boundingBox(),
      ];
      return box && bar ? bar.y - (box.y + box.height) : -1;
    })
    .toBeGreaterThanOrEqual(8);
});

test('a note typed back to what is saved leaves nothing to say or to retry', async ({ page }) => {
  await openApp(page, `/?id=${SECOND}`);
  const note = details(page).getByRole('textbox', { name: 'Note' });
  const notSaved = message(page, 'The note could not be saved.');
  await note.fill('Third floor');
  await expect(details(page).getByText('Saved', { exact: true })).toBeVisible();

  // One more letter cannot be saved. Taken out again, the field holds the saved note, and
  // nothing is written: the message goes by itself, long before its twelve seconds are over.
  await failNextWrite(page);
  await note.press('End');
  await note.pressSequentially('s');
  await expect(notSaved).toBeVisible();
  await note.press('Backspace');
  await expect(notSaved).toHaveCount(0);
  await expect(note).toHaveValue('Third floor');

  // A message on its way out can still be pressed for a moment. The page does that itself,
  // once the letter is gone and the field is left: the "Retry" must not write that letter.
  await failNextWrite(page);
  await note.pressSequentially('s');
  await expect(notSaved).toBeVisible();
  await note.evaluate((field: HTMLTextAreaElement) => {
    const pressRetry = () => {
      field.blur();
      document.querySelector<HTMLElement>('[data-sonner-toast] button[data-action]')?.click();
    };
    field.addEventListener('input', () => setTimeout(pressRetry, 0), { once: true });
  });
  await note.press('Backspace');
  await expect(notSaved).toHaveCount(0);
  await whenIdle(page);
  await expect(note).toHaveValue('Third floor');
  await reload(page);
  await expect(note).toHaveValue('Third floor');
});

test('the Retry of a note pressed twice in a row writes it once', async ({ page }) => {
  await openApp(page, `/?id=${SECOND}`);
  const note = details(page).getByRole('textbox', { name: 'Note' });
  const notSaved = message(page, 'The note could not be saved.');
  await failNextWrite(page);
  await note.fill('Third floor');
  await note.blur();
  await expect(notSaved).toBeVisible();

  // Enter twice on the button, the second while the message is on its way out. One write,
  // which fails here: were there two, the second would save the note under a message that
  // goes on saying it is not saved.
  await failNextWrite(page);
  await notSaved.getByRole('button', { name: 'Retry' }).evaluate((button: HTMLElement) => {
    button.click();
    button.click();
  });
  await whenIdle(page);
  await page.waitForTimeout(400); // longer than a message takes to leave the screen
  await expect(details(page).getByText('Not saved')).toBeVisible();
  await expect(notSaved).toHaveCount(1);

  await notSaved.getByRole('button', { name: 'Retry' }).click();
  await expect(details(page).getByText('Saved', { exact: true })).toBeVisible();
  await expect(notSaved).toHaveCount(0);
  await reload(page);
  await expect(note).toHaveValue('Third floor');
});

test('a note taken back while its save is on its way leaves nothing to say when that save fails', async ({
  page,
}) => {
  await openApp(page, `/?id=${SECOND}`);
  const note = details(page).getByRole('textbox', { name: 'Note' });
  const notSaved = message(page, 'The note could not be saved.');
  await note.fill('Third floor');
  await expect(details(page).getByText('Saved', { exact: true })).toBeVisible();

  // One more letter, whose save will fail. It has to go again while that save is on its way,
  // which the mock answers in 150 ms: the page takes it out itself, 20 ms after the pause that
  // starts the save, and notes that no answer had come by then.
  await failNextWrite(page);
  await note.evaluate((field: HTMLTextAreaElement) => {
    const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
    const takeBack = () => {
      setValue?.call(field, field.value.slice(0, -1));
      field.dispatchEvent(new Event('input', { bubbles: true }));
      (window as unknown as { unanswered: boolean }).unanswered =
        sessionStorage.getItem('pi:mock-fail-next-write') !== null;
    };
    field.addEventListener('input', () => setTimeout(takeBack, 820), { once: true });
  });
  await note.press('End');
  await note.pressSequentially('s');
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { unanswered?: boolean }).unanswered))
    .toBe(true);
  await expect(note).toHaveValue('Third floor');
  // The save has failed once the mock has used up its order to fail one.
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem('pi:mock-fail-next-write')))
    .toBeNull();
  await whenIdle(page);
  await page.waitForTimeout(400); // longer than a message takes to come up

  // The field holds the saved note: a message would say that a note is not saved which is, and
  // its "Retry" would write the letter that was taken out.
  await expect(notSaved).toHaveCount(0);
  await expect(details(page).getByRole('button', { name: 'Retry' })).toHaveCount(0);
  await expect(details(page).getByText('Saved', { exact: true })).toBeVisible();
  await reload(page);
  await expect(note).toHaveValue('Third floor');
});

test('Undo pressed twice in a row writes once', async ({ page }) => {
  await openApp(page);
  const left = message(page, 'Listing discarded.');
  const notSaved = message(page, 'The change could not be saved.');
  await item(page, NEWEST).hover();
  await discard(page, NEWEST).click();
  await expect(row(page, NEWEST)).toHaveCount(0);
  await expect(left).toBeVisible();
  await whenIdle(page);

  // Enter twice on the button, the second while the message is on its way out. One write,
  // which fails here: the listing stays discarded, and that is said. Were there two, the
  // second would bring the listing back with nothing said of the first.
  await failNextWrite(page);
  await left.getByRole('button', { name: 'Undo' }).evaluate((button: HTMLElement) => {
    button.click();
    button.click();
  });
  await expect(notSaved).toBeVisible();
  await whenIdle(page);
  await expect(row(page, NEWEST)).toHaveCount(0);

  await notSaved.getByRole('button', { name: 'Retry' }).click();
  await expect(row(page, NEWEST)).toHaveCount(1);
  await expect(notSaved).toHaveCount(0);
});

test('the keyboard returns to the open listing also when the row that took its place has left as well', async ({
  page,
}) => {
  await openApp(page, '/?mine=fav');
  expect(await rowIds(page)).toEqual(['MOCK000189', 'MOCK000071', 'MOCK000130']);
  const tabStop = sidePanel(page).locator('[data-rows] [data-row][tabindex="0"]');
  await row(page, 'MOCK000071').click();
  const favourite = details(page).getByRole('button', { name: 'Favourite' });
  await favourite.click();
  await expect(tabStop).toHaveAttribute('data-row', 'MOCK000130');
  // The marks are not read again while a write is on its way.
  await whenIdle(page);

  // The row that took its place loses its star on another device: the one before it is next.
  await page.evaluate(() =>
    (window as unknown as TestWindow).__test.markElsewhere({
      property_id: 'MOCK000130',
      status: null,
    }),
  );
  await returnToTab(page);
  await expect(tabStop).toHaveAttribute('data-row', 'MOCK000189');

  // The keyboard was not moved by the reader: the open listing, back in the view, has it again.
  await favourite.click();
  await expect(favourite).toHaveAttribute('aria-pressed', 'true');
  await expect(tabStop).toHaveAttribute('data-row', 'MOCK000071');
  await page.keyboard.press('Escape');
  await expect(row(page, 'MOCK000071')).toBeFocused();
});

// At its end a box of rows has no more to scroll: a row that leaves there would bring every
// row in sight down, and the one above it under the mouse.
for (const where of ['the list', 'the table', "a building's list"] as const) {
  test(`a discard at the end of ${where} leaves the rows where they are: the next press is the next row`, async ({
    page,
  }) => {
    const table = where === 'the table';
    const [address, region] = {
      'the list': ['/?p=12', sidePanel(page)] as const,
      'the table': ['/?v=table&p=12', tableOf(page)] as const,
      "a building's list": [`/?loc=${BUILDING_KEY}`, building(page)] as const,
    }[where];
    await openApp(page, address);
    const box = region.locator('[data-rows]');
    const ids = () =>
      box
        .locator('[data-row]')
        .evaluateAll((items) => items.map((item) => item.getAttribute('data-row') ?? ''));
    const rowOf = (id: string) => box.locator(`[data-row="${id}"]`);
    // In the table the two buttons are in the row; in a list they are next to it.
    const whole = (id: string) =>
      table
        ? rowOf(id)
        : box.getByRole('listitem').filter({ has: page.locator(`[data-row="${id}"]`) });
    const discardOf = (id: string) => whole(id).getByRole('button', { name: 'Discard' });
    const top = () => box.evaluate((element) => element.scrollTop);

    await box.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));
    const before = await ids();
    // Above the message of the discard, which comes up over the last rows of the table.
    const [sixthLast = '', fifthLast = ''] = before.slice(-6);
    await whole(sixthLast).hover();
    const { x, y } = await middle(discardOf(sixthLast));
    await page.mouse.move(x, y);
    const place = await top();
    expect(place).toBeGreaterThan(0);
    expect(await box.evaluate((element) => element.scrollHeight - element.clientHeight)).toBe(
      place,
    );
    await page.mouse.down();
    await page.mouse.up();
    await expect(rowOf(sixthLast)).toHaveCount(0);
    await whenIdle(page);
    expect(await top()).toBe(place);

    // The pointer has not moved: the row that came up under it is the one this press discards.
    await expect(discardOf(fifthLast)).toHaveCSS('opacity', '1');
    await page.mouse.down();
    await page.mouse.up();
    await expect(rowOf(fifthLast)).toHaveCount(0);
    expect(await ids()).toEqual(before.filter((id) => id !== sixthLast && id !== fifthLast));
    expect(query(page).id).toBeUndefined();

    // The room the two left at the end of the box is given back once the mouse is off the
    // rows: the box ends at its last line again.
    await page.mouse.move(x, 20);
    await expect
      .poll(() =>
        box.evaluate((element) => {
          const last = element.lastElementChild;
          const gap =
            element.getBoundingClientRect().bottom - (last?.getBoundingClientRect().bottom ?? 0);
          return Math.round(gap);
        }),
      )
      .toBe(0);
  });
}

// A page with another one after it is filled again from that one: its box stays as long as it
// was, and room kept there would add up, a row for every press, as the list is scrolled into it.
for (const where of ['the list', 'the table'] as const) {
  test(`a discard at the end of a page of ${where} that is filled again keeps no room there`, async ({
    page,
  }) => {
    const table = where === 'the table';
    await openApp(page, table ? '/?v=table' : '/');
    const box = (table ? tableOf(page) : sidePanel(page)).locator('[data-rows]');
    const rowOf = (id: string) => box.locator(`[data-row="${id}"]`);
    const whole = (id: string) =>
      table
        ? rowOf(id)
        : box.getByRole('listitem').filter({ has: page.locator(`[data-row="${id}"]`) });
    const discardOf = (id: string) => whole(id).getByRole('button', { name: 'Discard' });
    const state = () =>
      box.evaluate((element) => ({
        top: element.scrollTop,
        room: element.style.paddingBottom,
        rows: element.querySelectorAll('[data-row]').length,
      }));

    await box.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));
    const ids = await box
      .locator('[data-row]')
      .evaluateAll((items) => items.map((item) => item.getAttribute('data-row') ?? ''));
    // Above the message of the discard, as in the test before.
    const [sixthLast = '', fifthLast = ''] = ids.slice(-6);
    await whole(sixthLast).hover();
    const { x, y } = await middle(discardOf(sixthLast));
    await page.mouse.move(x, y);
    const before = await state();
    expect(before.rows).toBe(100);
    expect(before.top).toBeGreaterThan(0);
    expect(await box.evaluate((element) => element.scrollHeight - element.clientHeight)).toBe(
      before.top,
    );
    await page.mouse.down();
    await page.mouse.up();
    await expect(rowOf(sixthLast)).toHaveCount(0);
    await whenIdle(page);
    // A hundred rows again, scrolled as they were, and nothing added at the end of the box.
    expect(await state()).toEqual(before);

    // The pointer has not moved: the next press is the row that came up under it.
    await expect(discardOf(fifthLast)).toHaveCSS('opacity', '1');
    await page.mouse.down();
    await page.mouse.up();
    await expect(rowOf(fifthLast)).toHaveCount(0);
    await whenIdle(page);
    expect(await state()).toEqual(before);
  });
}

test('a row that leaves the end of a list barely longer than its box leaves the others where they are', async ({
  page,
}) => {
  // The view of the discarded listings, with one more of them than its box holds: what there
  // is to scroll is less than the height of a row.
  const discardThese = (ids: string[]) =>
    page.evaluate((list) => {
      const marks = list.map((id) => ({ property_id: id, status: 'discarded', note: null }));
      sessionStorage.setItem('pi:mock-user-state', JSON.stringify(marks));
    }, ids);
  await openApp(page);
  const newest = (await rowIds(page)).slice(0, 16);
  await discardThese(newest);
  await page.goto('/?mine=discarded');
  await whenIdle(page);
  const box = sidePanel(page).locator('[data-rows]');
  const fits = await box.evaluate((element) => Math.floor(element.clientHeight / 81));
  await discardThese(newest.slice(0, fits + 1));
  await page.reload();
  await whenIdle(page);
  await expect(box.locator('[data-row]')).toHaveCount(fits + 1);
  const top = () => box.evaluate((element) => element.scrollTop);

  await box.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));
  const before = await rowIds(page);
  const [thirdLast = '', secondLast = ''] = before.slice(-3);
  await item(page, thirdLast).hover();
  const { x, y } = await middle(discard(page, thirdLast));
  await page.mouse.move(x, y);
  const place = await top();
  expect(place).toBeGreaterThan(0);
  expect(place).toBeLessThan(81);
  // Released, the listing is discarded no more, and leaves this view.
  await page.mouse.down();
  await page.mouse.up();
  await expect(row(page, thirdLast)).toHaveCount(0);
  await whenIdle(page);
  expect(await top()).toBe(place);

  // The pointer has not moved: the next press is the row that came up under it.
  await page.mouse.down();
  await page.mouse.up();
  await expect(row(page, secondLast)).toHaveCount(0);
  expect(await rowIds(page)).toEqual(before.filter((id) => id !== thirdLast && id !== secondLast));
});
