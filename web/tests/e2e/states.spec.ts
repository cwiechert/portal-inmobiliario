import { count, expect, openApp, type Page, rows, sidePanel, test, whenIdle } from './helpers.ts';

// What the app says when something is wrong with all of the listings (design amendment 31), and
// the way past the filters and the map for the keyboard. The mock listings were updated on
// 04-12-2026 at 08:12, and for its database it is 08:30 of that day.

const notice = (page: Page) =>
  page.getByRole('status').filter({ hasText: /last updated|No connection/ });

/** Says what time it is for the database, before the page loads. */
async function setNow(page: Page, now: string) {
  await page.addInitScript((time) => sessionStorage.setItem('pi:mock-now', time), now);
}

test('nothing is said of fresh listings, and the account says when they were updated', async ({
  page,
}) => {
  await setNow(page, '2026-12-05T20:00:00');
  await openApp(page);
  await expect(notice(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Account' })).toContainText(
    'Listings updated04-dic 08:12',
  );
});

test('listings older than a day and a half say so, and can be loaded again', async ({ page }) => {
  await setNow(page, '2026-12-07T09:00:00');
  await openApp(page);
  await expect(notice(page)).toHaveText(
    'The homes for rent were last updated on 04-12-2026 at 08:12.',
  );
  // The rates say the day they are of.
  await expect(page.locator('header')).toContainText('UF of 04-dic$41.467,45');
  await expect(page.locator('header')).toContainText('Dollar of 03-dic$1.026,10');

  // The listings stay while they are asked for again. The button went away: the count has the
  // focus.
  const again = page.getByRole('button', { name: 'Load them again' });
  // The load takes 150 ms here: the page itself notes what it shows while the button is away.
  const away = await page.evaluateHandle(() => {
    const seen: { loading: boolean; rows: number }[] = [];
    const line = document.querySelector('p[role="status"]')?.parentElement;
    new MutationObserver(() => {
      if (line && !line.querySelector('button')) {
        seen.push({
          loading: line.textContent?.includes('Loading listings for rent…') ?? false,
          rows: document.querySelectorAll('[data-row]').length,
        });
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    return seen;
  });
  await again.click();
  await expect(count(page)).toBeFocused();
  await whenIdle(page);
  await expect(again).toBeVisible();
  const seen = await away.jsonValue();
  expect(seen.length).toBeGreaterThan(0);
  expect(seen.every(({ loading, rows }) => loading && rows === 100)).toBe(true);
});

test('without a connection it says so, until it is back', async ({ page, context }) => {
  await openApp(page);
  await context.setOffline(true);
  await expect(notice(page)).toContainText('No connection');
  await expect(rows(page)).toHaveCount(100);
  await context.setOffline(false);
  await expect(notice(page)).toHaveCount(0);
});

test('the first Tab reaches the way past the filters and the map', async ({ page }) => {
  const skip = page.getByRole('button', { name: 'Skip to the listings' });
  // To the first row; with the analysis in its place, to the count; to what is open.
  for (const [url, target] of [
    ['/', rows(page).first()],
    ['/?tab=analysis', count(page)],
    ['/?id=MOCK000061', page.getByRole('region', { name: 'Listing details' })],
    ['/?v=table', page.locator('[data-table] [data-row]').first()],
  ] as const) {
    if (url === '/') {
      await openApp(page);
      await page.reload();
    } else {
      await page.goto(url);
    }
    await whenIdle(page);
    await page.keyboard.press('Tab');
    await expect(skip).toBeFocused();
    // In sight only now.
    expect((await skip.boundingBox())?.height).toBeGreaterThan(20);
    await page.keyboard.press('Enter');
    await expect(target).toBeFocused();
    await expect(skip).toHaveCSS('width', '1px');
  }
  await expect(sidePanel(page)).toHaveCount(0);
});
