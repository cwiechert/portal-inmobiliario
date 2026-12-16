import {
  count,
  expect,
  type Locator,
  openApp,
  type Page,
  query,
  rowIds,
  rows,
  sidePanel,
  test,
  whenIdle,
} from './helpers.ts';

function tab(page: Page, name: 'List' | 'Analysis') {
  return sidePanel(page).getByRole('radio', { name, exact: true });
}

function analysis(page: Page) {
  return page.getByRole('region', { name: 'Analysis', exact: true });
}

/** A row of the table by bedrooms, as the text of its cells: the figure and the count. */
function cells(panel: Locator, bedrooms: string) {
  return panel
    .getByRole('row')
    .filter({ has: panel.page().getByRole('rowheader', { name: bedrooms, exact: true }) })
    .getByRole('cell')
    .evaluateAll((items) =>
      items.map((item) =>
        item.children.length === 0
          ? item.textContent
          : [...item.children].map((part) => part.textContent).join(' '),
      ),
    );
}

test('the analysis takes the place of the list, follows the filters and is in the address', async ({
  page,
}) => {
  await openApp(page);
  await expect(tab(page, 'List')).toBeChecked();
  await expect(analysis(page)).toHaveCount(0);

  // A row far down the list: its place is kept while the analysis is in front.
  const list = sidePanel(page).getByRole('list', { name: 'Results' });
  await list.evaluate((box) => box.scrollTo(0, 2000));
  await tab(page, 'Analysis').click();
  await expect(page).toHaveURL(/\?tab=analysis$/);
  await expect(rows(page)).toHaveCount(0);
  await expect(analysis(page)).toContainText('Analysis of 1.177 listings');
  await expect(analysis(page)).toContainText('median $1.698.000');
  await expect(analysis(page)).toContainText('median $22.451');
  await expect(analysis(page)).toContainText('median 77 m²');

  // A filter changes the figures; the table by bedrooms keeps its other rows to compare with.
  const two = await cells(analysis(page), '2');
  expect(two).toEqual(['$22.648 276', '$22.898 78', '$22.625 394']);
  await page.getByRole('button', { name: /^2 bedrooms, / }).click();
  await expect(count(page)).toContainText('404 homes for rent');
  await expect(analysis(page)).toContainText('Analysis of 404 listings');
  expect(await cells(analysis(page), '2')).toEqual(two);
  expect((await cells(analysis(page), '5+')).at(-1)).toBe('$22.189 53');
  await analysis(page).getByRole('radio', { name: 'Price', exact: true }).click();
  await expect
    .poll(async () => (await cells(analysis(page), '2')).at(-1))
    .toMatch(/^\$1\.\d{3}\.000 404$/);

  // The whole of it is in the link; Back returns to the list, where it was.
  await page.reload();
  await whenIdle(page);
  await expect(analysis(page)).toContainText('Analysis of 404 listings');
  await page.getByRole('button', { name: /^2 bedrooms, / }).click();
  await expect.poll(() => query(page)).toEqual({ tab: 'analysis' });
  await tab(page, 'List').click();
  await list.evaluate((box) => box.scrollTo(0, 2000));
  const before = await rowIds(page);
  await tab(page, 'Analysis').click();
  await expect(analysis(page)).toBeVisible();
  await page.goBack();
  await expect(tab(page, 'List')).toBeChecked();
  expect(await rowIds(page)).toEqual(before);
  expect(await list.evaluate((box) => box.scrollTop)).toBe(2000);
});

test('a marker opens its listing over the analysis, and closing it leads back', async ({
  page,
}) => {
  await openApp(page, '/?tab=analysis&id=MOCK000005');
  await expect(sidePanel(page)).toContainText('MOCK000005');
  await expect(analysis(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(analysis(page)).toBeVisible();
  await expect.poll(() => query(page)).toEqual({ tab: 'analysis' });
  // The list is behind it, so the keyboard goes to the count of the results.
  await expect(count(page)).toBeFocused();
});

test('the sales compare the two types, or show the one that is chosen', async ({ page }) => {
  await openApp(page, '/?op=sale&tab=analysis');
  const headers = analysis(page).getByRole('columnheader');
  await expect(headers).toHaveText(['Bedrooms', 'Apartments', 'Houses', 'All']);
  await expect(analysis(page)).toContainText('median UF 16.600');
  await expect(analysis(page)).not.toContainText('Furnished');
  // No apartment for sale has five bedrooms in this data.
  expect(await cells(analysis(page), '5+')).toEqual(['—', 'UF 110,0 146', 'UF 110,0 146']);
  await page.getByRole('button', { name: /^Houses, / }).click();
  await expect(headers).toHaveText(['Bedrooms', 'Houses']);
});

test('without a match it says so, and clearing the filters brings the figures back', async ({
  page,
}) => {
  await openApp(page, '/?tab=analysis&q=zzz');
  await expect(sidePanel(page).getByText('No listing matches these filters.').last()).toBeVisible();
  await sidePanel(page).getByRole('button', { name: 'Clear filters' }).last().click();
  await expect(analysis(page)).toContainText('Analysis of 1.177 listings');
  await expect(count(page)).toBeFocused();
});
