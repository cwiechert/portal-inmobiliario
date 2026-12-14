import {
  collectErrors,
  expect,
  jumpTo,
  openApp,
  rows,
  sidePanel,
  signIn,
  type TestWindow,
  test,
  whenIdle,
} from './helpers.ts';

// Mock mode: 1,180 active listings at 1,132 locations (src/mocks/generate.test.ts checks both).
// Three of them are outliers, each alone at its location, and hidden until asked for.
const LISTINGS = 1177;
const LOCATIONS = 1129;
const BUILDING_OF_18: [number, number] = [-70.614559, -33.425876];
const BUILDING_KEY = '-33.425876,-70.614559';
const SINGLE: [number, number] = [-70.564239, -33.404826];
const SINGLE_KEY = '-33.404826,-70.564239'; // MOCK000061
const PROJECT: [number, number] = [-70.514727, -33.357569];
const PROJECT_KEY = '-33.357569,-70.514727'; // MOCK000213

/** Page coordinates of a point of the map. */
async function screenPoint(page: Parameters<typeof whenIdle>[0], lngLat: [number, number]) {
  return page.evaluate((target) => {
    const { map } = (window as unknown as TestWindow).__test;
    const box = map.getCanvas().getBoundingClientRect();
    const point = map.project(target);
    return { x: box.left + point.x, y: box.top + point.y };
  }, lngLat);
}

test('the map draws one marker per location, in the colour of its price per m²', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page);

  expect(await page.evaluate(() => (window as unknown as TestWindow).__test.featureCount())).toBe(
    LOCATIONS,
  );

  // Everything is in view at first, each location as a marker of its own: they add up to every
  // listing. All five colours are there, and the grey of the ones without a known price.
  const drawn = await page.evaluate(() => {
    const { map } = (window as unknown as TestWindow).__test;
    const markers = new Map<unknown, { count: number; heat: unknown }>();
    for (const { properties } of map.queryRenderedFeatures({ layers: ['loc-circles'] })) {
      markers.set(properties.key, { count: Number(properties.count), heat: properties.heat ?? 0 });
    }
    const all = [...markers.values()];
    return {
      markers: all.length,
      listings: all.reduce((total, { count }) => total + count, 0),
      heats: [...new Set(all.map(({ heat }) => Number(heat)))].sort(),
    };
  });
  expect(drawn).toEqual({ markers: LOCATIONS, listings: LISTINGS, heats: [0, 1, 2, 3, 4, 5] });
  expect(errors).toEqual([]);
});

test('clicking a marker opens its listing, or the list of a building with several', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await signIn(page);
  await whenIdle(page);

  await jumpTo(page, SINGLE, 17);
  const single = await screenPoint(page, SINGLE);
  await page.mouse.click(single.x, single.y);
  await expect(page).toHaveURL(/\?id=MOCK000061$/);

  await jumpTo(page, BUILDING_OF_18, 17);
  const building = await screenPoint(page, BUILDING_OF_18);
  await page.mouse.click(building.x, building.y);
  await expect(page).toHaveURL(new RegExp(`\\?loc=${BUILDING_KEY}$`));
  await expect(sidePanel(page).getByRole('heading', { level: 2 })).toHaveText(
    '18 listings at this location',
  );
  await expect(rows(page)).toHaveCount(18);
  expect(errors).toEqual([]);
});

/** The locations a layer has on screen, by key. */
async function drawnBy(page: Parameters<typeof whenIdle>[0], layer: string) {
  return page.evaluate((id) => {
    const { map } = (window as unknown as TestWindow).__test;
    const keys = map
      .queryRenderedFeatures({ layers: [id] })
      .map(({ properties }) => String(properties.key));
    return [...new Set(keys)].sort();
  }, layer);
}

/** The price written under the marker of a location, or null when none is drawn there. */
async function priceUnder(page: Parameters<typeof whenIdle>[0], locKey: string) {
  return page.evaluate((key) => {
    const { map } = (window as unknown as TestWindow).__test;
    const drawn = map
      .queryRenderedFeatures({ layers: ['loc-price'] })
      .find(({ properties }) => properties.key === key);
    return drawn ? String(drawn.properties.label) : null;
  }, locKey);
}

test('closer in, the markers carry their counts and their prices', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);

  // From far away they are dots, without a word.
  expect(await drawnBy(page, 'loc-count')).toEqual([]);
  expect(await drawnBy(page, 'loc-price')).toEqual([]);

  // Part-way in, a building shows how many listings it has.
  await jumpTo(page, BUILDING_OF_18, 14);
  expect(await drawnBy(page, 'loc-count')).toContain(BUILDING_KEY);
  expect(await drawnBy(page, 'loc-price')).toEqual([]);

  // Close in, the prices are there too.
  await jumpTo(page, BUILDING_OF_18, 17);
  expect(await drawnBy(page, 'loc-circles')).toContain(BUILDING_KEY);
  expect(await drawnBy(page, 'loc-count')).toContain(BUILDING_KEY);
  expect(await drawnBy(page, 'loc-price')).not.toEqual([]);

  // The price under a marker is the lowest one there, the rent plus the common expenses. In
  // the building it is a listing that states none; the lone listing asks a rent of $940.000,
  // which is $1.113.000 with them.
  expect(await priceUnder(page, BUILDING_KEY)).toBe('from $730.000');
  await jumpTo(page, SINGLE, 17);
  expect(await priceUnder(page, SINGLE_KEY)).toBe('$1,1M');
  // A project that stands alone: there are dearer homes in it, as in a building.
  await jumpTo(page, PROJECT, 17);
  expect(await priceUnder(page, PROJECT_KEY)).toBe('from $1,7M');
  expect(errors).toEqual([]);
});

test('a click acts on what is under the pointer now, not at the last mouse move', async ({
  page,
}) => {
  await page.goto('/');
  await signIn(page);
  await whenIdle(page);

  // Rest the pointer on the middle of the map, then bring a marker under it without moving it.
  const centre = await page.evaluate(() => {
    const box = (window as unknown as TestWindow).__test.map.getCanvas().getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  await page.mouse.move(centre.x, centre.y);
  await jumpTo(page, SINGLE, 17);
  await page.mouse.down();
  await page.mouse.up();

  await expect(page).toHaveURL(/\?id=MOCK000061$/);
});

test('a click on a marker opens that marker, not a close neighbour', async ({ page }) => {
  await page.goto('/');
  await signIn(page);
  await whenIdle(page);

  // At this zoom the hit circle of MOCK000218's building covers the centre of MOCK000284's.
  const target: [number, number] = [-70.523561, -33.346091];
  await jumpTo(page, target, 15);
  const point = await screenPoint(page, target);
  await page.mouse.click(point.x, point.y);

  await expect(page).toHaveURL(/\?id=MOCK000284$/);
});

test('when the map code cannot be downloaded, the rest of the app still works', async ({
  page,
}) => {
  await page.route('**/assets/ListingsMap-*.js', (route) => route.abort('internetdisconnected'));
  await page.goto('/');
  await signIn(page);
  await whenIdle(page);

  const map = page.getByRole('region', { name: 'Map of listings' });
  await expect(map.getByRole('alert')).toContainText('The map could not be loaded.');
  await expect(rows(page)).toHaveCount(100);
  await expect(page.getByRole('button', { name: 'Account' })).toBeVisible();
});

test('when the base map is unreachable, the markers are drawn on a plain background', async ({
  page,
}) => {
  await page.route('https://tiles.openfreemap.org/styles/**', (route) =>
    route.fulfill({ status: 503, body: 'unavailable' }),
  );
  await page.goto('/');
  await signIn(page);
  await whenIdle(page);

  expect(await page.evaluate(() => (window as unknown as TestWindow).__test.featureCount())).toBe(
    LOCATIONS,
  );
  expect(await drawnBy(page, 'loc-circles')).toHaveLength(LOCATIONS);
});

test('the area the pipeline searched is outlined on the map', async ({ page }) => {
  await page.goto('/');
  await signIn(page);
  await whenIdle(page);

  const drawn = await page.evaluate(
    () =>
      (window as unknown as TestWindow).__test.map.queryRenderedFeatures({
        layers: ['search-area-outline'],
      }).length,
  );
  expect(drawn).toBeGreaterThan(0);
  await expect(
    page.getByRole('region', { name: 'Map of listings' }).getByText('Dashed line'),
  ).toBeVisible();
});
