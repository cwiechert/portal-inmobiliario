import { readFile } from 'node:fs/promises';
import {
  collectErrors,
  expect,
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
const ALL = '1.177 of 1.180 active listings';

const bar = (page: Page) => page.getByRole('search', { name: 'Filters' });
const count = (page: Page) => sidePanel(page).getByRole('heading', { level: 2 });
const details = (page: Page) => page.getByRole('region', { name: 'Listing details' });
const row = (page: Page, id: string) => sidePanel(page).locator(`[data-row="${id}"]`);
/** A row of the list together with the two buttons next to it. */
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
  await expect(
    bar(page).getByRole('list', { name: 'Filters in use' }).getByRole('listitem'),
  ).toHaveText(['Favourites']);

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
  await expect(count(page)).toHaveText('1.176 of 1.180 active listings');
  await expect(row(page, NEWEST)).toHaveCount(0);
  await expect.poll(() => features(page)).toBe(1128);
  await expect(sidePanel(page)).toContainText('1 discarded hidden');

  const discarded = message(page, 'Listing discarded.');
  await discarded.getByRole('button', { name: 'Undo' }).click();
  await expect(count(page)).toHaveText(ALL);
  expect((await rowIds(page))[0]).toBe(NEWEST);
  await expect(sidePanel(page)).not.toContainText('discarded hidden');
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
  // No other row has its two buttons in the Tab order: one row, and the two next to it.
  await expect(sidePanel(page).locator('[data-rows] button[tabindex="0"]')).toHaveCount(3);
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
  await expect(count(page)).toHaveText('1.176 of 1.180 active listings');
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
  await expect(count(page)).toHaveText('1.180 of 1.183 listings');
  expect((await rowIds(page))[0]).toBe(NEWEST);

  // Opened while it is discarded, its panel stays open when the mark is taken away.
  await chooseMine(page, 'Discarded');
  await row(page, NEWEST).click();
  const pressed = details(page).getByRole('button', { name: 'Discard' });
  await expect(pressed).toHaveAttribute('aria-pressed', 'true');
  await pressed.click();
  await expect(pressed).toHaveAttribute('aria-pressed', 'false');
  await details(page).getByRole('button', { name: 'Close' }).click();
  await expect(sidePanel(page)).toContainText('No listing is discarded.');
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
  await expect(count(page)).toHaveText('1.180 of 1.183 listings');
  expect(errors).toEqual([]);
});

test('the marks are exported as a CSV file', async ({ page }) => {
  await openApp(page);
  await item(page, NEWEST).hover();
  await discard(page, NEWEST).click();
  await expect(row(page, NEWEST)).toHaveCount(0);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export my marks' }).click();
  const file = await download;
  // The date is the pipeline's "today", not the browser's.
  expect(file.suggestedFilename()).toBe('rentals-marks-2026-12-04.csv');
  const text = await readFile(await file.path(), 'utf8');
  // The mark in front tells Excel the file is UTF-8; the lines end as CSV asks.
  expect(text.split('\r\n')).toEqual([
    '﻿listing_id,status,note,title,url,listed',
    'MOCK000071,favorite,,3 bedroom apartment in Providencia,https://example.com/listings/MOCK000071,no',
    'MOCK000118,discarded,,2 bedroom apartment in Lo Barnechea,https://example.com/listings/MOCK000118,yes',
    'MOCK000130,favorite,Ask whether it is still free,2 bedroom apartment in Lo Barnechea,https://example.com/listings/MOCK000130,no',
    'MOCK000189,favorite,,1 bedroom apartment in Providencia,https://example.com/listings/MOCK000189,no',
    '',
  ]);
});

test('a row of the table has the two buttons, and they do not open the listing', async ({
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
  await expect(tableOf(page)).toContainText('1 discarded hidden');
  await message(page, 'Listing discarded.').getByRole('button', { name: 'Undo' }).click();
  await expect(favourite).toHaveAttribute('aria-pressed', 'true');
  await expect(tableOf(page)).not.toContainText('discarded hidden');

  // With the keyboard: Enter on a button presses it, and does not open the row it is in.
  await tableRow.focus();
  await page.keyboard.press('Tab');
  await expect(favourite).toBeFocused();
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
  await expect(sidePanel(page)).toContainText('No listing is discarded.');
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
  await expect(message(page, 'The change could not be saved.')).toBeVisible();
  await whenIdle(page);
  // The discard was saved, and what the failure took back was not it.
  await expect(row(page, NEWEST)).toHaveCount(0);
  await expect(count(page)).toHaveText('1.176 of 1.180 active listings');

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

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);

  // Nor does it come back with the next session.
  await signIn(page);
  await whenIdle(page);
  await expect(count(page)).toHaveText(ALL);
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
  await expect(star(page, NEWEST)).toHaveAttribute('aria-pressed', 'false');
});

test('without marks there is nothing to export, and the button can still be read on the band', async ({
  page,
}) => {
  // An account that has marked nothing yet, as every account starts.
  await page.addInitScript(() => sessionStorage.setItem('pi:mock-user-state', '[]'));
  await openApp(page);
  const button = page.getByRole('button', { name: 'Export my marks' });
  await expect(button).toHaveAttribute('aria-disabled', 'true');

  // Its text against the band behind it, as the browser paints the two. Fainter than a button
  // that works, and still plain to read: 3 to 1 at the least.
  const contrast = await button.evaluate((element) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const band = element.closest('header');
    if (!context || !band) {
      return 0;
    }
    // The luminance of the colours painted one over the other.
    const luminance = (colours: string[]) => {
      context.clearRect(0, 0, 1, 1);
      for (const colour of colours) {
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
    const behind = getComputedStyle(band).backgroundColor;
    const text = luminance([behind, getComputedStyle(element).color]);
    const ground = luminance([behind]);
    return (Math.max(text, ground) + 0.05) / (Math.min(text, ground) + 0.05);
  });
  expect(contrast).toBeGreaterThanOrEqual(3);
});
