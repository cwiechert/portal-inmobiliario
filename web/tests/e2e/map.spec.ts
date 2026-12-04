import { collectErrors, expect, signIn, type TestWindow, test, whenIdle } from './helpers.ts';

// Mock mode: 1,180 active listings at 1,132 locations (src/mocks/generate.test.ts checks both).
const LISTINGS = 1180;
const LOCATIONS = 1132;
const BUILDING_OF_18: [number, number] = [-70.614559, -33.425876];
const BUILDING_KEY = '-33.425876,-70.614559';
const SINGLE: [number, number] = [-70.564239, -33.404826];

/** Page coordinates of a point of the map. */
async function screenPoint(page: Parameters<typeof whenIdle>[0], lngLat: [number, number]) {
  return page.evaluate((target) => {
    const { map } = (window as unknown as TestWindow).__test;
    const box = map.getCanvas().getBoundingClientRect();
    const point = map.project(target);
    return { x: box.left + point.x, y: box.top + point.y };
  }, lngLat);
}

test('the map holds one marker per location and clusters them when zoomed out', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await signIn(page);
  await whenIdle(page);

  expect(await page.evaluate(() => (window as unknown as TestWindow).__test.featureCount())).toBe(
    LOCATIONS,
  );

  // Everything is in view at first: clusters plus loose markers add up to every listing.
  const drawn = await page.evaluate(() => {
    const { map } = (window as unknown as TestWindow).__test;
    const clusters = new Map<unknown, number>();
    for (const feature of map.queryRenderedFeatures({ layers: ['clusters'] })) {
      clusters.set(feature.properties.cluster_id, Number(feature.properties.listings));
    }
    const loose = new Map<unknown, number>();
    for (const feature of map.queryRenderedFeatures({ layers: ['loc-hit'] })) {
      loose.set(feature.properties.key, Number(feature.properties.count));
    }
    const sum = (values: Iterable<number>) => [...values].reduce((total, n) => total + n, 0);
    return { clusters: clusters.size, listings: sum(clusters.values()) + sum(loose.values()) };
  });
  expect(drawn.clusters).toBeGreaterThan(0);
  expect(drawn.listings).toBe(LISTINGS);
  expect(errors).toEqual([]);
});

test('clicking a cluster zooms in', async ({ page }) => {
  await page.goto('/');
  await signIn(page);
  await whenIdle(page);

  const before = await page.evaluate(() => (window as unknown as TestWindow).__test.map.getZoom());
  const cluster = await page.evaluate(() => {
    const { map } = (window as unknown as TestWindow).__test;
    const [first] = map.queryRenderedFeatures({ layers: ['clusters'] });
    return first?.geometry.coordinates ?? null;
  });
  expect(cluster).not.toBeNull();
  const point = await screenPoint(page, cluster as [number, number]);
  await page.mouse.click(point.x, point.y);

  await expect
    .poll(() => page.evaluate(() => (window as unknown as TestWindow).__test.map.getZoom()))
    .toBeGreaterThan(before);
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
  const selected = page.getByRole('region', { name: 'Selected listing' });
  await expect(selected.getByRole('heading', { level: 2 })).toHaveText(
    '18 listings at this location',
  );
  await expect(selected.getByRole('listitem')).toHaveCount(18);
  expect(errors).toEqual([]);
});

/** The clusters or locations a layer has on screen, by id. */
async function drawnBy(page: Parameters<typeof whenIdle>[0], layer: string) {
  return page.evaluate((id) => {
    const { map } = (window as unknown as TestWindow).__test;
    const keys = map
      .queryRenderedFeatures({ layers: [id] })
      .map(({ properties }) => String(properties.cluster_id ?? properties.key));
    return [...new Set(keys)].sort();
  }, layer);
}

async function jumpTo(
  page: Parameters<typeof whenIdle>[0],
  center: [number, number],
  zoom: number,
) {
  await page.evaluate((view) => (window as unknown as TestWindow).__test.map.jumpTo(view), {
    center,
    zoom,
  });
  await whenIdle(page);
}

test('clusters and markers are drawn with their labels', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await signIn(page);
  await whenIdle(page);

  // First view: every cluster shows its number.
  const clusters = await drawnBy(page, 'clusters');
  expect(clusters).not.toEqual([]);
  expect(await drawnBy(page, 'cluster-count')).toEqual(clusters);

  // Part-way in, locations outside any cluster are drawn next to the clusters.
  await jumpTo(page, BUILDING_OF_18, 13);
  expect(await drawnBy(page, 'clusters')).not.toEqual([]);
  const loose = await drawnBy(page, 'loc-hit');
  expect(loose).not.toEqual([]);
  expect(await drawnBy(page, 'loc-circles')).toEqual(loose);

  // Close in: no clusters; the building shows how many listings it has, and prices are drawn.
  await jumpTo(page, BUILDING_OF_18, 17);
  expect(await drawnBy(page, 'clusters')).toEqual([]);
  expect(await drawnBy(page, 'loc-circles')).toContain(BUILDING_KEY);
  expect(await drawnBy(page, 'loc-count')).toContain(BUILDING_KEY);
  expect(await drawnBy(page, 'loc-price')).not.toEqual([]);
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
  await expect(page.getByRole('table').locator('tbody tr')).toHaveCount(100);
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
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
  expect(await drawnBy(page, 'clusters')).not.toEqual([]);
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
