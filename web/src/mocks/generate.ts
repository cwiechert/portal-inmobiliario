// Synthetic data for mock mode and end-to-end tests. Nothing here comes from the real database.
// The generators are seeded, so every run produces the same 1,200 rents and 600 sales. Derived
// columns follow the formulas of all_listings_v (sql/migrations/010_kinds_and_pages.sql), so the
// rows look like real ones.
import type {
  Currency,
  ListingPage,
  ListingRow,
  PriceVersion,
  Rates,
  SearchArea,
} from '@/data/schema';

/** check-bundle.mjs fails a normal build that contains `41467.45`, this module's UF value. */
export const MOCK_RATES: Rates = {
  now_cl: '2026-12-04T08:30:00',
  today_cl: '2026-12-04',
  uf_date: '2026-12-04',
  uf_clp: 41467.45,
  usd_date: '2026-12-03',
  usd_clp: 1026.1,
  tracking_start_date: '2026-11-30',
  last_sync_at: '2026-12-04T08:12:03',
};

/** A rectangle around every mock listing, like the one the real pipeline records per run. */
export const MOCK_SEARCH_AREA: SearchArea = {
  run_at: '2026-12-04T08:12:03',
  lat_min: -33.455,
  lat_max: -33.33,
  lon_min: -70.635,
  lon_max: -70.495,
};

export const MOCK_LISTING_COUNT = 1200;
/** Ids look like `MOCK000001`. */
export const MOCK_ID_PREFIX = 'MOCK';
export const MOCK_SALE_COUNT = 600;
/** Ids look like `SALE100001`: as long as the others, with numbers that no rent has. */
export const SALE_ID_PREFIX = 'SALE';
const FIRST_SALE = 100_001;

const SEED = 20261204;
/** The building fees are drawn from numbers of their own (see `generateListings`). */
const FEE_SEED = 20261205;
/** Nine listings in ten state their building fees. */
const WITH_FEE = 0.9;
/** So is which listings are houses and which are projects. */
const KIND_SEED = 20261214;
/** The first listings share buildings (see `locationIndex`); a house stands alone. */
const FIRST_HOUSE = 60;
const HOUSES = 0.1;
const PROJECTS = 0.01;
/** Of the houses that state no building fees, those whose page was not read yet. */
const UNREAD = 0.5;
/** MOCK000560, a large house: the longest rent a row can show whose page was not read. */
const LARGE_HOUSE = 559;
/** The sales are drawn from numbers of their own (see `generateSales`). */
const SALE_SEED = 20261215;
/** The first sales are apartments of one building. */
const SALE_TOWER = 12;
/** Of the sales, those whose page was not read yet: they have no date. */
const UNREAD_SALES = 1 / 3;
/**
 * The sales the end-to-end tests name, by their place. SALE100021 is a house at UF 110.000, the
 * longest price a row can show; SALE100022 is published in pesos; the page of SALE100023 was not
 * read, and it is where MOCK000061 is; SALE100024 has 5.200 m² (the one outlier); SALE100025 is a project.
 */
const DEAR_SALE = 20;
const SALE_IN_PESOS = 21;
const UNREAD_SALE = 22;
const WIDE_SALE = 23;
const SALE_PROJECT = 24;
/** Where MOCK000061 is, alone among the rents: a marker of both modes. */
const SHARED_PLACE = { lat: -33.404826, lon: -70.564239 };
const DELISTED = 20;
const UNDATED = 30;
const CHANGED = 40;
/** Of the listings whose price changed, MOCK000149 came down from a higher one and then rose. */
const DROPPED_THEN_ROSE = 3 + 5 * 29;
/** How far its first price was over the one it has now. */
const HIGHEST = 1.12;
/** One sale in forty has changed its price, from this many times the one it has now. */
const SALE_CHANGES = [1.06, 1.13, 0.95] as const;
const SALE_CHANGE_EVERY = 40;
const SYNC_TIME = 'T08:12:03';
/** A run reads the pages of the listings it saw for the first time once its sync is done. */
const PAGE_TIME = 'T08:21:47';
/** What a page holds is drawn from numbers of its own, per listing (see `generateListingPage`). */
const PAGE_SEED = 20261207;
/** And the land of a house from others: it takes none from the rest of its page. */
const LAND_SEED = 20271214;
/** One house in twenty has a page that states no land. */
const WITHOUT_LAND = 0.05;
/**
 * What a page may state as the orientation, in the words of whoever published it: also nothing
 * at all, and the signs of markup, which the app has to draw as the text they are.
 */
const ORIENTATIONS = [
  'Norte',
  'Nororiente',
  'Oriente',
  'Suroriente',
  'Sur',
  'Surponiente',
  'Poniente',
  'Norponiente',
  '',
  '<b>Norte</b> & oriente',
] as const;

const AREAS = [
  { name: 'Las Condes', lat: -33.411, lon: -70.565, ppm2: 19_000 },
  { name: 'Providencia', lat: -33.43, lon: -70.61, ppm2: 18_000 },
  { name: 'Vitacura', lat: -33.39, lon: -70.59, ppm2: 22_000 },
  { name: 'Lo Barnechea', lat: -33.355, lon: -70.52, ppm2: 17_000 },
] as const;

/** mulberry32: a small, fast, seedable generator. */
function makeRandom(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    chance: (p: number) => next() < p,
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)] as T,
  };
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function addDays(date: string, days: number): string {
  const utc = new Date(`${date}T00:00:00Z`);
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function toClp(price: number, currency: Currency): number {
  if (currency === 'CLF') return price * (MOCK_RATES.uf_clp ?? 0);
  if (currency === 'USD') return price * (MOCK_RATES.usd_clp ?? 0);
  return price;
}

/** A price in `currency` worth about `clp` pesos, rounded the way people publish prices. */
function publishedPrice(clp: number, currency: Currency): number {
  if (currency === 'CLF') return Math.max(1, Math.round(clp / (MOCK_RATES.uf_clp ?? 1)));
  if (currency === 'USD') return Math.round(clp / (MOCK_RATES.usd_clp ?? 1) / 50) * 50;
  return Math.round(clp / 10_000) * 10_000;
}

/** Listings 0-17 share one building and 18-29 another; 30-59 come in threes; the rest are alone. */
function locationIndex(index: number): number {
  if (index < 18) return 0;
  if (index < 30) return 1;
  if (index < 60) return 2 + Math.floor((index - 30) / 3);
  return index;
}

export function generateListings(): ListingRow[] {
  const random = makeRandom(SEED);
  // The fees came after everything else: drawn from `random`, they would have moved every
  // other field of every listing, and with them what the end-to-end tests expect.
  const feeRandom = makeRandom(FEE_SEED);
  // And the kinds after the fees, for the same reason.
  const kindRandom = makeRandom(KIND_SEED);
  const today = MOCK_RATES.today_cl;
  const trackingStart = MOCK_RATES.tracking_start_date ?? today;

  const places = new Map<number, { lat: number; lon: number; area: (typeof AREAS)[number] }>();
  const placeFor = (index: number) => {
    const key = locationIndex(index);
    let place = places.get(key);
    if (!place) {
      const area = random.pick(AREAS);
      place = {
        area,
        lat: round(area.lat + (random.next() - 0.5) * 0.03, 6),
        lon: round(area.lon + (random.next() - 0.5) * 0.03, 6),
      };
      places.set(key, place);
    }
    return place;
  };

  // Which listings get the special cases. Spread over the range so groups include some of them.
  // Delisted rows stay out of the 18- and 12-listing buildings and the undated and changed sets,
  // so the app (which loads active rows only) still sees every case.
  const delisted = new Set(Array.from({ length: DELISTED }, (_, k) => 70 + k * 59));
  const undated = new Set(Array.from({ length: UNDATED }, (_, k) => 11 + k * 39));
  const changed = new Set(Array.from({ length: CHANGED }, (_, k) => 3 + k * 29));

  return Array.from({ length: MOCK_LISTING_COUNT }, (_, index): ListingRow => {
    const number = String(index + 1).padStart(6, '0');
    const id = `${MOCK_ID_PREFIX}${number}`;
    const place = placeFor(index);

    const bedrooms = random.pick([0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 5]);
    const bathrooms = random.chance(0.03)
      ? null
      : Math.max(1, Math.min(bedrooms + random.int(-1, 1), 5));
    let useful: number | null = 25 + bedrooms * 22 + random.int(-8, 25);
    let total: number | null = Math.round(useful * (1 + random.next() * 0.2));
    if (random.chance(0.04)) {
      useful = null;
      total = random.chance(0.5) ? null : total;
    }

    const roll = random.next();
    let currency: Currency = roll < 0.55 ? 'CLF' : roll < 0.95 ? 'CLP' : 'USD';
    const area = useful ?? total ?? 60;
    let price = publishedPrice(area * place.area.ppm2 * (0.8 + random.next() * 0.5), currency);

    // The outliers the quality flags must catch (milestone 10).
    const outlier = index - 100;
    const bedroomsOut = outlier === 0 ? 140 : bedrooms;
    if (outlier === 1) useful = 19_356;
    if (outlier === 2) {
      currency = 'CLF';
      price = 18_850;
    }
    if (index === LARGE_HOUSE) {
      currency = 'CLF';
      price = 128;
      useful = 290;
    }

    const isUndated = undated.has(index);
    const isDelisted = delisted.has(index);
    const seenLater =
      isUndated || random.chance(0.85) ? trackingStart : addDays(trackingStart, random.int(1, 4));
    // A delisted listing was seen at least one day before the sync that missed it.
    const firstSeen = isDelisted && seenLater >= today ? addDays(today, -1) : seenLater;
    // A delisting is seen by a sync that already ran, so it is never after today.
    const delistedDate = isDelisted
      ? ([addDays(firstSeen, 1 + (index % 3)), today].sort()[0] ?? today)
      : null;
    const endDate = delistedDate ?? today;

    let listedDate: string | null = null;
    let source: ListingRow['listed_date_source'] = 'unknown';
    if (!isUndated && firstSeen > trackingStart) {
      listedDate = firstSeen;
      source = 'first_seen';
    } else if (!isUndated) {
      listedDate = addDays(trackingStart, -random.int(1, 700));
      source = 'published';
    }

    // Price history: the previous version and the peak, in pesos.
    let prevPrice: number | null = null;
    let changeCount = 0;
    let changedAt: string | null = null;
    let peakClp = toClp(price, currency);
    if (changed.has(index)) {
      changeCount = index === DROPPED_THEN_ROSE ? 2 : random.int(1, 3);
      const factor = index === DROPPED_THEN_ROSE ? 0.9 : random.pick([1.05, 1.08, 1.1, 0.95, 0.92]);
      prevPrice = publishedPrice(toClp(price, currency) * factor, currency);
      changedAt = `${[addDays(firstSeen, 1), today].sort()[0] ?? today}${SYNC_TIME}`;
      peakClp = Math.max(peakClp, toClp(prevPrice, currency));
      if (index === DROPPED_THEN_ROSE) {
        peakClp = toClp(price, currency) * HIGHEST; // dropped from a higher price, then rose
      }
    }

    const priceClp = toClp(price, currency);
    const ufClp = MOCK_RATES.uf_clp ?? 1;

    // Its kind. The three numbers are drawn for every listing, so one does not depend on what
    // the others are.
    const drawnHouse = kindRandom.chance(HOUSES);
    const drawnUnread = kindRandom.chance(UNREAD);
    const drawnProject = kindRandom.chance(PROJECTS);
    const isHouse =
      index === LARGE_HOUSE || (drawnHouse && index >= FIRST_HOUSE && bedroomsOut > 0);
    // A house's card gives one area, nearly always the built one. The only total area it may
    // have is the land, which is no area to live in: without the built one it has none.
    if (isHouse && useful !== null) total = null;
    const areaM2 = isHouse ? useful : (useful ?? total);
    const prevClp = prevPrice === null ? null : toClp(prevPrice, currency);

    // Building fees: a multiple of $1.000 between 8% and 25% of the rent. Both numbers are
    // drawn for every listing, so a fee does not depend on which other listings have one.
    const statesFee = feeRandom.chance(WITH_FEE);
    const feeThousands = feeRandom.int(
      Math.ceil((priceClp * 0.08) / 1000),
      Math.floor((priceClp * 0.25) / 1000),
    );
    const fee = statesFee ? feeThousands * 1000 : null;
    // A fee is read on the listing's page: only a listing without one can be unread.
    const isUnread = isHouse && fee === null && (index === LARGE_HOUSE || drawnUnread);
    const totalClp = priceClp + (fee ?? 0);

    return {
      id,
      operation: 'rent',
      property_type: isHouse ? 'house' : 'apartment',
      is_project: drawnProject && !isHouse,
      title:
        bedroomsOut === 0
          ? `Studio in ${place.area.name}`
          : `${bedroomsOut} bedroom ${isHouse ? 'house' : 'apartment'} in ${place.area.name}`,
      url: `https://example.com/listings/${id}`,
      lat: place.lat,
      lon: place.lon,
      price,
      currency,
      price_clp: Math.round(priceClp),
      price_uf: currency === 'CLF' ? round(price, 2) : round(priceClp / ufClp, 2),
      bedrooms: bedroomsOut,
      bathrooms,
      useful_area_m2: useful,
      total_area_m2: total,
      area_m2: areaM2,
      price_clp_per_m2: areaM2 ? Math.round(priceClp / areaM2) : null,
      price_uf_per_m2: areaM2 ? round(priceClp / ufClp / areaM2, 3) : null,
      furnished: random.chance(0.1) ? null : random.chance(0.22),
      first_seen_at: `${firstSeen}${SYNC_TIME}`,
      last_seen_at: `${isDelisted ? addDays(endDate, -1) : today}${SYNC_TIME}`,
      delisted_at: delistedDate === null ? null : `${delistedDate}${SYNC_TIME}`,
      listed_date: listedDate,
      listed_date_source: source,
      days_on_market: listedDate === null ? null : daysBetween(listedDate, endDate),
      min_days_on_market: daysBetween(firstSeen, endDate),
      // Shaped like a picture id of the portal (`776757-MLC81360217425_122024`), with the
      // listing's number in it. The last number drawn for a row.
      cover_id: random.chance(0.05) ? null : `${number}-MLC${number.padStart(11, '0')}_122026`,
      // Every page was read on the listing's first day, except those of the ended listings and
      // of a few houses: they are the rows that show a listing whose page was not read.
      page_read_at: isDelisted || isUnread ? null : `${firstSeen}${PAGE_TIME}`,
      price_changed_at: changedAt,
      prev_price: prevPrice,
      prev_currency: prevPrice === null ? null : currency,
      price_change_pct: prevClp === null ? null : round(((priceClp - prevClp) / prevClp) * 100, 1),
      drop_from_peak_pct: round(((priceClp - peakClp) / peakClp) * 100, 1),
      price_change_count: changeCount,
      common_expenses_clp: fee,
      // The rent rounded, plus the fee: what the view's exact arithmetic gives. Rounding the
      // sum of floats instead can land a peso higher (UF 50 is 2.073.372,4999999998 here).
      total_clp: Math.round(priceClp) + (fee ?? 0),
      total_clp_per_m2: areaM2 ? Math.round(totalClp / areaM2) : null,
    };
  });
}

/**
 * The sales, all of them listed: half of them houses, each alone at its place, and half
 * apartments. A price is the area at UF 60 to 150 per m², in round figures. No fee joins it, and
 * nothing says whether a home is furnished, as in the real ones. More than the usual `count`
 * (the volume of the real ones, some 15,000) keeps the first ones as they are.
 */
export function generateSales(count = MOCK_SALE_COUNT): ListingRow[] {
  const random = makeRandom(SALE_SEED);
  const today = MOCK_RATES.today_cl;
  const uf = MOCK_RATES.uf_clp ?? 1;
  const drawPlace = () => {
    const area = random.pick(AREAS);
    return {
      area,
      lat: round(area.lat + (random.next() - 0.5) * 0.03, 6),
      lon: round(area.lon + (random.next() - 0.5) * 0.03, 6),
    };
  };
  const tower = drawPlace();

  return Array.from({ length: count }, (_, index): ListingRow => {
    const number = String(FIRST_SALE + index);
    const id = `${SALE_ID_PREFIX}${number}`;
    const named = index >= DEAR_SALE && index <= SALE_PROJECT;
    // Every number is drawn for every sale, so one does not depend on what the others are.
    const ownPlace = drawPlace();
    const drawnHouse = random.chance(0.5);
    const drawnRooms = random.next();
    const drawnArea = random.next();
    const ufPerM2 = 60 + random.next() * 90;
    const drawnUnread = random.chance(UNREAD_SALES);
    // Squared: most of them recent, as in the real ones.
    const drawnDays = Math.floor(700 * random.next() ** 2);

    const inTower = index < SALE_TOWER;
    const place = inTower
      ? tower
      : index === UNREAD_SALE
        ? { ...ownPlace, ...SHARED_PLACE }
        : ownPlace;
    const isHouse = named ? index !== SALE_PROJECT : drawnHouse && !inTower;
    const [fewest, most] = isHouse ? [3, 6] : [1, 4];
    const bedrooms = fewest + Math.floor(drawnRooms * (most - fewest + 1));
    const [smallest, largest] = isHouse ? [90, 400] : [30, 200];
    let area = Math.round(smallest + drawnArea * (largest - smallest));
    let inUf = Math.round((area * ufPerM2) / 50) * 50;
    if (index === DEAR_SALE) {
      area = 900;
      inUf = 110_000;
    } else if (index === WIDE_SALE) {
      area = 5200;
      inUf = 60_000;
    }

    const currency: Currency = index === SALE_IN_PESOS ? 'CLP' : 'CLF';
    const price = currency === 'CLF' ? inUf : Math.round((inUf * uf) / 1_000_000) * 1_000_000;
    const priceClp = Math.round(toClp(price, currency));
    const priceUf = priceClp / uf;

    // A few of those the tests do not name changed their price in the last run.
    const changes = index > SALE_PROJECT && index % SALE_CHANGE_EVERY === 0;
    const factor = SALE_CHANGES[(index / SALE_CHANGE_EVERY) % SALE_CHANGES.length] ?? 1;
    const before = changes ? Math.round((price * factor) / 10) * 10 : null;
    const isUnread = index === UNREAD_SALE || (drawnUnread && !named);
    const listedDate = isUnread ? null : addDays(today, -drawnDays);
    const firstSeen = addDays(today, -1);

    return {
      id,
      operation: 'sale',
      property_type: isHouse ? 'house' : 'apartment',
      is_project: index === SALE_PROJECT,
      title: `${bedrooms} bedroom ${isHouse ? 'house' : 'apartment'} for sale in ${place.area.name}`,
      url: `https://example.com/listings/${id}`,
      lat: place.lat,
      lon: place.lon,
      price,
      currency,
      price_clp: priceClp,
      price_uf: round(priceUf, 2),
      bedrooms,
      bathrooms: Math.max(1, bedrooms - 1),
      useful_area_m2: area,
      // Only its page states it, as that of nearly every real listing.
      total_area_m2: null,
      area_m2: area,
      price_clp_per_m2: Math.round(priceClp / area),
      price_uf_per_m2: round(priceUf / area, 3),
      furnished: null,
      first_seen_at: `${firstSeen}${SYNC_TIME}`,
      last_seen_at: `${today}${SYNC_TIME}`,
      delisted_at: null,
      listed_date: listedDate,
      listed_date_source: listedDate === null ? 'unknown' : 'published',
      days_on_market: listedDate === null ? null : daysBetween(listedDate, today),
      min_days_on_market: 1,
      cover_id: `${number}-MLC${number.padStart(11, '0')}_122026`,
      page_read_at: isUnread ? null : `${firstSeen}${PAGE_TIME}`,
      price_changed_at: before === null ? null : `${today}${SYNC_TIME}`,
      prev_price: before,
      prev_currency: before === null ? null : currency,
      price_change_pct: before === null ? null : round((price / before - 1) * 100, 1),
      drop_from_peak_pct: before === null ? 0 : round(Math.min(price / before - 1, 0) * 100, 1),
      price_change_count: before === null ? 0 : 1,
      common_expenses_clp: null,
      total_clp: priceClp,
      total_clp_per_m2: Math.round(priceClp / area),
    };
  });
}

/**
 * The land of a house, which its page states as the total area: `1.040 m²`, from a little over
 * the built area to four times that. Null where the page does not state it.
 */
function landOf(house: ListingRow, number: string): string | null {
  const random = makeRandom(LAND_SEED + Number(number));
  const stated = !random.chance(WITHOUT_LAND);
  const land = Math.round((house.useful_area_m2 ?? 150) * (1.1 + random.next() * 2.9));
  return stated ? `${withPoints(land)} m²` : null;
}

/** With a point before every three digits, as the portal writes figures: `1.040`. */
function withPoints(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+$)/g, '.');
}

/**
 * What the pipeline read on a listing's own page, as its row of property_pages: 3 to 30
 * pictures and a few specifications. Null for a page that was never read (the 20 ended
 * listings and a few houses). Every page is drawn from numbers of its own, so it moves no
 * value of a row and does not depend on the pages drawn before it.
 */
export function generateListingPage(listing: ListingRow): ListingPage | null {
  if (listing.page_read_at === null) {
    return null;
  }
  const number = listing.id.slice(MOCK_ID_PREFIX.length);
  const random = makeRandom(PAGE_SEED + Number(number));

  // The page states the cover first: the first id is the one a row has as its `cover_id`
  // (which one listing in twenty does not have: its card came without a picture).
  const pictureIds = Array.from(
    { length: random.int(3, 30) },
    (_, place) => `${number}-MLC${String(place).padStart(2, '0')}${number.padStart(9, '0')}_122026`,
  );

  const isHouse = listing.property_type === 'house';
  // In the page's words: Spanish names, and texts as it states them (`350.000 CLP`).
  const specs: [string, string][] = [];
  const state = (name: string, text: string | null) => {
    if (text !== null) {
      specs.push([name, text]);
    }
  };
  const totalArea = listing.operation === 'sale' ? listing.area_m2 : listing.total_area_m2;
  const m2 = (value: number | null) => (value === null ? null : `${value} m²`);
  const count = (value: number | null) => (value === null ? null : String(value));
  // `173.000 CLP`: the fee the row has. A house for rent without one states a fee all the same,
  // of about 1% of its rent: too low for the view to count it, as those of many real houses are.
  // So does every sale, $1.000 per m²: a fee never joins the price of a sale.
  const pesos = (value: number | null) => (value === null ? null : `${withPoints(value)} CLP`);
  const saleFee = listing.operation === 'sale' ? (listing.area_m2 ?? 0) * 1000 : null;
  const lowFee = isHouse ? Math.ceil((listing.price_clp ?? 0) / 100_000) * 1000 : null;
  state('Superficie total', isHouse ? landOf(listing, number) : m2(totalArea));
  state('Superficie útil', m2(listing.useful_area_m2));
  state('Dormitorios', count(listing.bedrooms));
  state('Baños', count(listing.bathrooms));
  state('Estacionamientos', String(random.int(0, 2)));
  state('Bodegas', String(random.int(0, 1)));
  state('Gastos comunes', pesos(listing.common_expenses_clp ?? saleFee ?? lowFee));
  state('Número de piso de la unidad', String(random.int(1, 24)));
  state('Orientación', random.pick(ORIENTATIONS));
  state('Admite mascotas', random.pick(['Sí', 'No']));

  return { property_id: listing.id, picture_ids: pictureIds, specs };
}

/**
 * The versions of a listing, as price_history_v gives them: evenly spread from the day it was
 * first seen to the last change of its price, which ends in the two prices its row has. The
 * earlier ones go between those two. One more version keeps the first price: something else of
 * the listing changed.
 */
export function generatePriceHistory(listing: ListingRow): PriceVersion[] {
  const { price, currency, prev_price: before, price_change_count: changes } = listing;
  if (price === null || currency === null) {
    return [];
  }
  const start = Date.parse(`${listing.first_seen_at}Z`);
  const end = Date.parse(`${listing.price_changed_at ?? listing.first_seen_at}Z`);
  const droppedThenRose = listing.id === `${MOCK_ID_PREFIX}000${DROPPED_THEN_ROSE + 1}`;
  const versionAt = (value: number, part: number): PriceVersion => {
    const clp = toClp(value, currency);
    return {
      version: new Date(start + (end - start) * part).toISOString().slice(0, 19),
      price: value,
      currency,
      price_clp: Math.round(clp),
      price_uf: round(clp / (MOCK_RATES.uf_clp ?? 1), 2),
    };
  };
  const priceOf = (step: number) => {
    if (step === 0 && droppedThenRose) {
      return round(price * HIGHEST, 2);
    }
    return (changes - step) % 2 === 0 ? price : (before ?? price);
  };
  const versions = Array.from({ length: changes + 1 }, (_, step) =>
    versionAt(priceOf(step), changes === 0 ? 0 : step / changes),
  );
  return changes === 0
    ? versions
    : [...versions.slice(0, 1), versionAt(priceOf(0), 0.5 / changes), ...versions.slice(1)];
}
