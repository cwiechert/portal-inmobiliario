import { describe, expect, it } from 'vitest';
import {
  ListingPageSchema,
  ListingRowSchema,
  PriceVersionSchema,
  parseRows,
  RatesSchema,
  SearchAreaSchema,
} from '@/data/schema';
import { priceSteps } from '@/domain/priceHistory';
import { isOutlier } from '@/domain/quality';
import {
  generateListingPage,
  generateListings,
  generatePriceHistory,
  generateSales,
  MOCK_LISTING_COUNT,
  MOCK_RATES,
  MOCK_SALE_COUNT,
  MOCK_SEARCH_AREA,
} from './generate';

const rows = generateListings();
const sales = generateSales();

function locationKey(row: { lat: number; lon: number }) {
  return `${row.lat.toFixed(6)},${row.lon.toFixed(6)}`;
}

describe('mock data', () => {
  it('parses with the same schemas as real data', () => {
    expect(parseRows(ListingRowSchema, rows)).toMatchObject({ dropped: 0 });
    expect(RatesSchema.parse(MOCK_RATES)).toEqual(MOCK_RATES);
  });

  it('has a search area that contains every listing', () => {
    const area = SearchAreaSchema.parse(MOCK_SEARCH_AREA);
    for (const row of rows) {
      expect(row.lat > area.lat_min && row.lat < area.lat_max).toBe(true);
      expect(row.lon > area.lon_min && row.lon < area.lon_max).toBe(true);
    }
  });

  it('is the same on every run', () => {
    expect(generateListings()).toEqual(rows);
  });

  it('has the agreed size and unique ids', () => {
    expect(rows).toHaveLength(MOCK_LISTING_COUNT);
    expect(new Set(rows.map((row) => row.id)).size).toBe(MOCK_LISTING_COUNT);
  });

  it('includes buildings with 18 and 12 active listings', () => {
    const sizes = new Map<string, number>();
    for (const row of rows.filter((r) => r.delisted_at === null)) {
      sizes.set(locationKey(row), (sizes.get(locationKey(row)) ?? 0) + 1);
    }
    const counts = [...sizes.values()];
    expect(Math.max(...counts)).toBe(18);
    expect(counts).toContain(12);
  });

  it('covers the cases the app has to handle', () => {
    const count = (predicate: (row: (typeof rows)[number]) => boolean) =>
      rows.filter(predicate).length;
    expect(new Set(rows.map((row) => row.currency))).toEqual(new Set(['CLF', 'CLP', 'USD']));
    expect(count((row) => row.delisted_at !== null)).toBe(20);
    expect(count((row) => row.listed_date_source === 'unknown')).toBe(30);
    expect(count((row) => row.listed_date_source === 'first_seen')).toBeGreaterThan(0);
    expect(count((row) => row.price_change_count > 0)).toBe(40);
    expect(count((row) => row.bathrooms === null)).toBeGreaterThan(0);
    expect(count((row) => row.area_m2 === null)).toBeGreaterThan(0);
    expect(count((row) => row.cover_id === null)).toBeGreaterThan(0);
    expect(count((row) => row.bedrooms === 140)).toBe(1);
    expect(count((row) => row.useful_area_m2 === 19_356)).toBe(1);
    expect(count((row) => row.currency === 'CLF' && row.price === 18_850)).toBe(1);
  });

  it('keeps every special case among the active listings', () => {
    const active = rows.filter((row) => row.delisted_at === null);
    expect(active.filter((row) => row.listed_date_source === 'unknown')).toHaveLength(30);
    expect(active.filter((row) => row.price_change_count > 0)).toHaveLength(40);
  });

  it('never dates an event after the last sync', () => {
    const lastSync = MOCK_RATES.last_sync_at ?? '';
    for (const row of rows) {
      for (const value of [row.delisted_at, row.last_seen_at, row.price_changed_at]) {
        if (value !== null) expect(value <= lastSync).toBe(true);
      }
      expect(row.first_seen_at <= (row.last_seen_at ?? lastSync)).toBe(true);
      if (row.delisted_at !== null) expect(row.first_seen_at < row.delisted_at).toBe(true);
    }
  });

  it('keeps unknown dates without days on market', () => {
    for (const row of rows.filter((r) => r.listed_date_source === 'unknown')) {
      expect(row.listed_date).toBeNull();
      expect(row.days_on_market).toBeNull();
      expect(row.first_seen_at.startsWith(MOCK_RATES.tracking_start_date ?? '')).toBe(true);
    }
  });

  it('gives every listing but 53 a cover id of its own, shaped like a picture id of the portal', () => {
    const covers = rows.flatMap((row) => row.cover_id ?? []);
    expect(covers).toHaveLength(MOCK_LISTING_COUNT - 53);
    expect(new Set(covers).size).toBe(covers.length);
    for (const cover of covers) {
      expect(cover).toMatch(/^\d{6}-MLC\d{11}_122026$/);
    }
    // The listings without a cover are the ones that had none before the covers came from the
    // portal: whether a listing has one is still the last number drawn for its row.
    const without = rows.filter((row) => row.cover_id === null).map((row) => row.id);
    expect(without.slice(0, 3)).toEqual(['MOCK000015', 'MOCK000025', 'MOCK000055']);
  });

  it('has read the page of every listing but the 20 that ended and four houses', () => {
    const unread = rows.filter((row) => row.page_read_at === null);
    expect(unread.filter((row) => row.delisted_at !== null)).toHaveLength(20);
    const waiting = unread.filter((row) => row.delisted_at === null);
    expect(waiting).toHaveLength(4);
    for (const row of waiting) {
      // A fee is read on the page, so these listings have none.
      expect(row).toMatchObject({ property_type: 'house', common_expenses_clp: null });
    }
    for (const row of rows) {
      if (row.page_read_at !== null) {
        // On the listing's first day, after that day's sync, and never later than "now".
        expect(row.page_read_at.slice(0, 10)).toBe(row.first_seen_at.slice(0, 10));
        expect(row.page_read_at > row.first_seen_at).toBe(true);
        expect(row.page_read_at <= MOCK_RATES.now_cl).toBe(true);
      }
    }
  });

  it('gives about nine listings in ten building fees, in thousands, of 8% to 25% of the rent', () => {
    const withFee = rows.filter((row) => row.common_expenses_clp !== null);
    const share = withFee.length / rows.length;
    expect(share).toBeGreaterThan(0.87);
    expect(share).toBeLessThan(0.93);
    for (const row of withFee) {
      const fee = row.common_expenses_clp ?? 0;
      const rent = row.price_clp ?? 0;
      expect(fee % 1000).toBe(0);
      expect(fee).toBeGreaterThanOrEqual(rent * 0.08);
      expect(fee).toBeLessThanOrEqual(rent * 0.25);
    }
  });

  it('adds the fees to the rent the way all_listings_v does', () => {
    // The view divides before it rounds, so for the price per m² the rent is taken with its
    // decimals. The total is the rounded rent plus the fee, to the peso: the rent and the fee
    // shown under a price must add up to it.
    const rate = { CLP: 1, CLF: MOCK_RATES.uf_clp ?? 0, USD: MOCK_RATES.usd_clp ?? 0 };
    for (const row of rows) {
      const rent = (row.price ?? 0) * rate[row.currency ?? 'CLP'];
      const total = rent + (row.common_expenses_clp ?? 0);
      expect(row.price_clp).toBe(Math.round(rent));
      expect(row.total_clp).toBe((row.price_clp ?? 0) + (row.common_expenses_clp ?? 0));
      expect(row.total_clp_per_m2).toBe(
        row.area_m2 === null ? null : Math.round(total / row.area_m2),
      );
    }
  });

  it('leaves the total of a listing without fees at its rent', () => {
    const rentOnly = rows.filter((row) => row.common_expenses_clp === null);
    expect(rentOnly.length).toBeGreaterThan(0);
    for (const row of rentOnly) {
      expect(row.total_clp).toBe(row.price_clp);
      expect(row.total_clp_per_m2).toBe(row.price_clp_per_m2);
    }
  });

  it('draws the fees from numbers of their own: the listings the specs know are as before', () => {
    // What the end-to-end specs read of these two listings. The fields from before the fees
    // (place, rent, area) must stay as they were when anything is added to the generator.
    expect(rows[60]).toMatchObject({
      id: 'MOCK000061',
      lat: -33.404826,
      lon: -70.564239,
      price: 940_000,
      currency: 'CLP',
      area_m2: 46,
      price_clp_per_m2: 20_435,
      cover_id: '000061-MLC00000000061_122026',
      page_read_at: '2026-11-30T08:21:47',
      common_expenses_clp: 173_000,
      total_clp: 1_113_000,
      total_clp_per_m2: 24_196,
    });
    expect(rows[6]).toMatchObject({
      id: 'MOCK000007',
      lat: -33.425876,
      lon: -70.614559,
      price: 730_000,
      currency: 'CLP',
      area_m2: 45,
      cover_id: '000007-MLC00000000007_122026',
      page_read_at: '2026-11-30T08:21:47',
      common_expenses_clp: null,
      total_clp: 730_000,
      total_clp_per_m2: 16_222,
    });
  });

  it('turns some of the listings into houses, and leaves the rest of each as it was', () => {
    const houses = rows.filter((row) => row.property_type === 'house');
    expect(houses).toHaveLength(118);
    expect(houses.filter((row) => row.delisted_at === null)).toHaveLength(116);
    expect(new Set(rows.map((row) => row.operation))).toEqual(new Set(['rent']));
    // Each stands alone: no house in the buildings the specs open.
    const places = new Map<string, number>();
    for (const row of rows) {
      places.set(locationKey(row), (places.get(locationKey(row)) ?? 0) + 1);
    }
    expect(houses.every((row) => places.get(locationKey(row)) === 1)).toBe(true);
    for (const row of houses) {
      expect(row.title).toMatch(/^\d bedroom house in /);
      // As the view: the area of a house is the built one or none, never its land.
      expect(row.area_m2).toBe(row.useful_area_m2);
    }
    expect(houses.some((row) => row.area_m2 === null && row.total_area_m2 !== null)).toBe(true);
    // One of them in full: its place, its rent, its area and its cover are the ones it had as
    // an apartment. Its card's total area went, and its page states a land.
    expect(rows[296]).toMatchObject({
      id: 'MOCK000297',
      property_type: 'house',
      is_project: false,
      title: '3 bedroom house in Las Condes',
      lat: -33.407817,
      lon: -70.56399,
      price: 2_340_000,
      currency: 'CLP',
      bedrooms: 3,
      useful_area_m2: 110,
      total_area_m2: null,
      area_m2: 110,
      listed_date: '2026-12-03',
      cover_id: '000297-MLC00000000297_122026',
      page_read_at: '2026-12-03T08:21:47',
      common_expenses_clp: 276_000,
      total_clp: 2_616_000,
    });
    const page = generateListingPage(rows[296] as (typeof rows)[number]);
    expect(page?.specs?.slice(0, 2)).toEqual([
      ['Superficie total', '196 m²'],
      ['Superficie útil', '110 m²'],
    ]);
  });

  it('has one large house whose page was not read, with the longest rent such a row shows', () => {
    expect(rows[559]).toMatchObject({
      id: 'MOCK000560',
      property_type: 'house',
      price: 128,
      currency: 'CLF',
      area_m2: 290,
      page_read_at: null,
      common_expenses_clp: null,
      total_clp: 5_307_834,
    });
  });

  it('marks a few apartments as projects', () => {
    const projects = rows.filter((row) => row.is_project);
    expect(projects).toHaveLength(10);
    expect(projects.every((row) => row.property_type === 'apartment')).toBe(true);
  });

  it('has a listing that dropped and then rose', () => {
    const rose = rows.filter(
      (row) =>
        row.price_change_count >= 2 &&
        (row.price_change_pct ?? 0) > 0 &&
        (row.drop_from_peak_pct ?? 0) < 0,
    );
    expect(rose.length).toBeGreaterThan(0);
  });
});

describe('mock pages', () => {
  const pages = rows.map((row) => generateListingPage(row));
  const read = rows.flatMap((row, index) => {
    const page = pages[index];
    return page ? [{ row, page }] : [];
  });

  it('gives every listing whose page was read a row of property_pages, and the others none', () => {
    expect(read).toHaveLength(MOCK_LISTING_COUNT - 24);
    rows.forEach((row, index) => {
      expect(pages[index] === null).toBe(row.page_read_at === null);
    });
    for (const { row, page } of read) {
      expect(page.property_id).toBe(row.id);
      expect(ListingPageSchema.parse(page)).toEqual(page);
    }
  });

  it('gives a page 3 to 30 pictures of its own, shaped like picture ids, the cover first', () => {
    const counts = read.map(({ page }) => page.picture_ids.length);
    expect(Math.min(...counts)).toBe(3);
    expect(Math.max(...counts)).toBe(30);
    const all = read.flatMap(({ page }) => page.picture_ids);
    expect(new Set(all).size).toBe(all.length);
    for (const id of all) {
      expect(id).toMatch(/^\d{6}-MLC\d{11}_122026$/);
    }
    for (const { row, page } of read) {
      if (row.cover_id !== null) {
        expect(page.picture_ids[0]).toBe(row.cover_id);
      }
    }
  });

  it('states a few specifications, each name once, and the building fees the row has', () => {
    for (const { row, page } of read) {
      const specs = page.specs ?? [];
      expect(specs.length).toBeGreaterThanOrEqual(7);
      expect(specs.length).toBeLessThanOrEqual(10);
      expect(new Set(specs.map(([name]) => name)).size).toBe(specs.length);
      // As a page states them: `173.000 CLP`. No pair when the listing states no fee.
      const text = specs.find(([name]) => name === 'Gastos comunes')?.[1] ?? null;
      const fee = text === null ? null : Number(text.replace(' CLP', '').replaceAll('.', ''));
      if (text !== null) {
        expect(text).toMatch(/^\d{1,3}(\.\d{3})+ CLP$/);
      }
      if (row.property_type === 'house' && row.common_expenses_clp === null) {
        // A fee the view does not count: under 2% of the rent.
        expect(fee).toBeGreaterThan(0);
        expect(fee).toBeLessThan((row.price_clp ?? 0) * 0.02);
      } else {
        expect(fee).toBe(row.common_expenses_clp);
      }
    }
  });

  it('states the land of a house as its total area, but for a few that state none', () => {
    const lands = read
      .filter(({ row }) => row.property_type === 'house')
      .map(({ row, page }) => ({
        built: row.useful_area_m2,
        land: page.specs?.find(([name]) => name === 'Superficie total')?.[1] ?? null,
      }));
    expect(lands.filter(({ land }) => land === null)).toHaveLength(7);
    for (const { built, land } of lands) {
      if (land !== null) {
        expect(land).toMatch(/^(\d{1,3}|\d{1,3}(\.\d{3})+) m²$/);
        expect(Number(land.replace(' m²', '').replaceAll('.', ''))).toBeGreaterThan(built ?? 0);
      }
    }
  });

  it('is the same on every run, whatever page is drawn first', () => {
    expect([...rows].reverse().map((row) => generateListingPage(row))).toEqual(
      [...pages].reverse(),
    );
    // And drawing the pages took no number from the rows.
    expect(generateListings()).toEqual(rows);
  });

  it('has the pages the specs know', () => {
    const number = (place: number) => String(place).padStart(2, '0');
    // MOCK000061: nine pictures, and its fee among what the page states.
    expect(pages[60]).toEqual({
      property_id: 'MOCK000061',
      picture_ids: Array.from(
        { length: 9 },
        (_, place) => `000061-MLC${number(place)}000000061_122026`,
      ),
      specs: [
        ['Superficie total', '54 m²'],
        ['Superficie útil', '46 m²'],
        ['Dormitorios', '1'],
        ['Baños', '2'],
        ['Estacionamientos', '0'],
        ['Bodegas', '0'],
        ['Gastos comunes', '173.000 CLP'],
        ['Número de piso de la unidad', '11'],
        ['Orientación', 'Surponiente'],
        ['Admite mascotas', 'Sí'],
      ],
    });
    // MOCK000051: the most pictures, and a text with the signs of markup.
    expect(pages[50]?.picture_ids).toHaveLength(30);
    expect(pages[50]?.specs).toContainEqual(['Orientación', '<b>Norte</b> & oriente']);
    // MOCK000060: a name the page states without a text. MOCK000002: the fewest pictures.
    expect(pages[59]?.specs).toContainEqual(['Orientación', '']);
    expect(pages[1]?.picture_ids).toHaveLength(3);
    // MOCK000015 has no cover on its card, and its page has pictures all the same.
    expect(rows[14]?.cover_id).toBeNull();
    expect(pages[14]?.picture_ids).toHaveLength(19);
  });
});

describe('mock price histories', () => {
  const changed = [...rows, ...sales].filter((row) => row.price_change_count > 0);

  it('has changes in both modes, down and up', () => {
    const drops = (operation: string) =>
      changed
        .filter((row) => row.operation === operation)
        .map((row) => (row.drop_from_peak_pct ?? 0) < 0);
    expect(drops('rent')).toHaveLength(40);
    expect(drops('sale')).toHaveLength(14);
    for (const operation of ['rent', 'sale']) {
      expect(new Set(drops(operation))).toEqual(new Set([true, false]));
    }
  });

  it('agrees with the row: as many steps as changes, its last two prices and its highest', () => {
    for (const row of changed) {
      const versions = parseRows(PriceVersionSchema, generatePriceHistory(row));
      expect(versions.dropped).toBe(0);
      const steps = priceSteps(versions.rows, row.operation);
      // One more version than steps: something else of the listing changed.
      expect(versions.rows).toHaveLength(steps.length + 1);
      expect(steps).toHaveLength(row.price_change_count + 1);
      expect(new Set(steps.map(({ at }) => at)).size).toBe(steps.length);
      expect(steps[0]?.at).toBe(row.first_seen_at);
      expect(steps.at(-1)).toMatchObject({ at: row.price_changed_at, price: row.price });
      expect(steps.at(-2)?.price).toBe(row.prev_price);
      expect(steps.at(-1)?.change).toBeCloseTo(row.price_change_pct ?? 0, 0);
      const highest = Math.max(...versions.rows.map(({ price_clp }) => price_clp ?? 0));
      const below = ((row.price_clp ?? 0) / highest - 1) * 100;
      expect(below).toBeCloseTo(row.drop_from_peak_pct ?? 0, 0);
    }
  });
});

describe('mock sales', () => {
  const byId = new Map(sales.map((row) => [row.id, row]));

  it('parse with the same schema as real data, inside the searched area', () => {
    expect(parseRows(ListingRowSchema, sales)).toMatchObject({ dropped: 0 });
    for (const row of sales) {
      expect(row.lat > MOCK_SEARCH_AREA.lat_min && row.lat < MOCK_SEARCH_AREA.lat_max).toBe(true);
      expect(row.lon > MOCK_SEARCH_AREA.lon_min && row.lon < MOCK_SEARCH_AREA.lon_max).toBe(true);
    }
  });

  it('are as many as asked for, the first ones the usual ones', () => {
    const many = generateSales(15_000);
    expect(many).toHaveLength(15_000);
    expect(many.slice(0, MOCK_SALE_COUNT)).toEqual(sales);
    expect(new Set(many.map((row) => row.id)).size).toBe(15_000);
  });

  it('are the same on every run, with ids and covers that no rent has', () => {
    expect(generateSales()).toEqual(sales);
    expect(sales).toHaveLength(MOCK_SALE_COUNT);
    const ids = new Set([...rows, ...sales].map((row) => row.id));
    expect(ids.size).toBe(MOCK_LISTING_COUNT + MOCK_SALE_COUNT);
    const covers = [...rows, ...sales].flatMap((row) => row.cover_id ?? []);
    expect(new Set(covers).size).toBe(covers.length);
  });

  it('say of a sale what the view says: no fee, no furnishing, its price as the total', () => {
    for (const row of sales) {
      expect(row).toMatchObject({
        operation: 'sale',
        furnished: null,
        common_expenses_clp: null,
        delisted_at: null,
      });
      expect(row.total_clp).toBe(row.price_clp);
      expect(row.total_clp_per_m2).toBe(row.price_clp_per_m2);
      // The date is on the page of the listing: none without it.
      expect(row.listed_date === null).toBe(row.page_read_at === null);
      expect(row.days_on_market === null).toBe(row.page_read_at === null);
    }
  });

  it('are houses and apartments, twelve of them in one building', () => {
    const houses = sales.filter((row) => row.property_type === 'house');
    expect(houses.length).toBeGreaterThan(250);
    expect(sales.length - houses.length).toBeGreaterThan(250);
    const tower = sales.filter(
      (row) => locationKey(row) === locationKey(sales[0] ?? { lat: 0, lon: 0 }),
    );
    expect(tower).toHaveLength(12);
    expect(tower.every((row) => row.property_type === 'apartment')).toBe(true);
    const unread = sales.filter((row) => row.page_read_at === null).length;
    expect(unread).toBeGreaterThan(150);
    expect(unread).toBeLessThan(250);
  });

  it('have the ones the specs name', () => {
    const house = { property_type: 'house', is_project: false };
    expect(byId.get('SALE100021')).toMatchObject({
      ...house,
      price: 110_000,
      currency: 'CLF',
      total_clp: 4_561_419_500,
      page_read_at: '2026-12-03T08:21:47',
    });
    expect(byId.get('SALE100022')).toMatchObject({ ...house, currency: 'CLP' });
    const unread = byId.get('SALE100023');
    expect(unread).toMatchObject({ ...house, page_read_at: null });
    const sameAs = rows.filter((row) => unread && locationKey(row) === locationKey(unread));
    expect(sameAs.map((row) => row.id)).toEqual(['MOCK000061']);
    expect(byId.get('SALE100024')).toMatchObject({ ...house, area_m2: 5200 });
    expect(byId.get('SALE100025')).toMatchObject({ property_type: 'apartment', is_project: true });
    // The wide one is the only outlier.
    expect(sales.filter(isOutlier).map((row) => row.id)).toEqual(['SALE100024']);
  });

  it('have a page that states a fee, which is not in the price', () => {
    const page = ListingPageSchema.parse(generateListingPage(byId.get('SALE100021') as never));
    expect(page.picture_ids[0]).toBe('100021-MLC00000100021_122026');
    expect(page.specs?.map(([name]) => name)).toContain('Gastos comunes');
    expect(generateListingPage(byId.get('SALE100023') as never)).toBeNull();
  });
});
