// Every view of the app against axe, the checker of accessibility rules (design 6, milestone 17):
// names of the controls, roles, headings, landmarks, contrast. Both projects run it.
import { AxeBuilder } from '@axe-core/playwright';
import { expect, openApp, type Page, sidePanel, test, whenIdle } from './helpers.ts';

/**
 * What axe finds wrong in what is on screen, one line for each element. What fades in is there
 * in full first: until then its letters are too faint for the contrast.
 */
async function problems(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().length), { message: 'still moving' })
    .toBe(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.flatMap(({ id, impact, help, nodes }) =>
    nodes.map((node) => `${id} (${impact}): ${help}: ${node.target.join(' ')}`),
  );
}

/** The views an address leads to. */
const VIEWS = {
  'the map': '/',
  'the table, or the list of a phone': '/?v=table',
  'the sales': '/?op=sale&v=table',
  'the analysis': '/?tab=analysis',
  'the analysis under the small map': '/?v=table&tab=analysis',
  'a listing whose price changed': '/?id=MOCK000149',
  'a listing the portal dropped': '/?id=MOCK000071',
  'a building': '/?loc=-33.425876,-70.614559',
  'the comparison': '/?cmp=MOCK000118,MOCK000297,MOCK000071',
  'no results': '/?v=table&q=nothing',
  'the favourites': '/?v=table&mine=fav',
  'filters that are set': '/?beds=2&pmin=800000&dmin=3',
};

for (const [name, address] of Object.entries(VIEWS)) {
  test(`axe finds nothing wrong in ${name}`, async ({ page }) => {
    await openApp(page, address);
    expect(await problems(page)).toEqual([]);
  });
}

test('axe finds nothing wrong in the sign-in page, nor in its error', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByLabel('Email')).toBeVisible();
  expect(await problems(page)).toEqual([]);
  await page.getByLabel('Email').fill('demo@example.com');
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect(await problems(page)).toEqual([]);
});

test('axe finds nothing wrong in what opens over the page', async ({ page, isMobile }) => {
  if (!isMobile) {
    // The width where the filters have no column and open in the sheet.
    await page.setViewportSize({ width: 1100, height: 800 });
  }
  await openApp(page);
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Account' })).toBeVisible();
  expect(await problems(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Filters/ }).click();
  await expect(page.getByRole('dialog', { name: 'Filters' })).toBeVisible();
  expect(await problems(page)).toEqual([]);
});

test('axe finds nothing wrong in the picked listings, the notice of old data and a message', async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem('pi:mock-now', '2026-12-09T08:12:03'));
  await openApp(page, '/?cmp=MOCK000118,MOCK000297');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('region', { name: 'Comparison', exact: true })).toBeVisible();
  await page.goto('/?id=MOCK000061');
  await whenIdle(page);
  await sidePanel(page).getByRole('button', { name: 'Discard' }).click();
  await expect(page.locator('[data-sonner-toast]')).toBeVisible();
  expect(await problems(page)).toEqual([]);
});
