import { describe, expect, it } from 'vitest';
import {
  activeGroups,
  applyFilters,
  choiceCounts,
  countDiscarded,
  countOutliers,
  countUndated,
  FILTER_GROUPS,
  type Filters,
  histogram,
  inOwnMoney,
  isNew,
  NO_FILTERS,
  priceInMoney,
  rangeDomain,
  rangeDomains,
  rangeValues,
  viewBase,
} from './filters';
import { type Marks, NO_MARKS } from './marks';
import { listing } from './testListing';

type Extra = Parameters<typeof listing>[3];
const row = (id: string, extra: Extra = {}) => listing(id, -33.4, -70.6, extra);
const ids = (rows: readonly { id: string }[]) => rows.map((item) => item.id).join(' ');
const filtered = (rows: Parameters<typeof applyFilters>[0], filters: Partial<Filters>) =>
  ids(applyFilters(rows, { ...NO_FILTERS, ...filters }, NO_MARKS));

describe('applyFilters', () => {
  it('lets every normal listing through when nothing is set, in the order given', () => {
    const rows = [row('B'), row('A'), row('C')];
    expect(filtered(rows, {})).toBe('B A C');
  });

  describe('text', () => {
    const rows = [
      row('MLC1', { title: 'Depto. en Ñuñoa con Terraza' }),
      row('MLC2', { title: 'Amplio departamento, terraza y vista' }),
      row('MLC3', { title: null }),
    ];

    it('ignores case and accents', () => {
      expect(filtered(rows, { q: 'nunoa' })).toBe('MLC1');
      expect(filtered(rows, { q: 'TERRAZA' })).toBe('MLC1 MLC2');
      expect(filtered(rows, { q: 'ñuñoa' })).toBe('MLC1');
    });

    it('needs every word, in any order', () => {
      expect(filtered(rows, { q: 'terraza depto' })).toBe('MLC1');
      expect(filtered(rows, { q: '  terraza   vista ' })).toBe('MLC2');
      expect(filtered(rows, { q: 'terraza piscina' })).toBe('');
    });

    it('finds a listing by its id, whatever its title', () => {
      expect(filtered(rows, { q: 'MLC3' })).toBe('MLC3');
      expect(filtered(rows, { q: ' mlc2 ' })).toBe('MLC2');
    });

    it('treats blank text as no filter', () => {
      expect(filtered(rows, { q: '   ' })).toBe('MLC1 MLC2 MLC3');
    });
  });

  describe('ranges', () => {
    const rows = [
      row('A', { total_clp: 900_000, area_m2: 40, total_clp_per_m2: 22_500 }),
      row('B', { total_clp: 1_500_000, area_m2: 75, total_clp_per_m2: 20_000 }),
      row('C', { total_clp: 2_400_000, area_m2: 150, total_clp_per_m2: 16_000 }),
      row('D', { total_clp: null, area_m2: null, total_clp_per_m2: null }),
    ];

    it('includes both ends of the price', () => {
      expect(filtered(rows, { pmin: 900_000, pmax: 1_500_000 })).toBe('A B');
      expect(filtered(rows, { pmin: 1_500_001 })).toBe('C');
      expect(filtered(rows, { pmax: 899_999 })).toBe('');
    });

    it('reads the price as the rent plus the building fees, and the price per m² on it', () => {
      // The rent of E is under a bound of $1.000.000; with its fees the price is over it.
      const withFees = [
        row('E', {
          price_clp: 950_000,
          common_expenses_clp: 120_000,
          total_clp: 1_070_000,
          price_clp_per_m2: 15_833,
          total_clp_per_m2: 17_833,
        }),
        row('F', {
          price_clp: 980_000,
          total_clp: 980_000,
          price_clp_per_m2: 16_333,
          total_clp_per_m2: 16_333,
        }),
      ];
      expect(filtered(withFees, { pmax: 1_000_000 })).toBe('F');
      expect(filtered(withFees, { pmin: 1_000_000 })).toBe('E');
      expect(filtered(withFees, { ppmax: 17_000 })).toBe('F');
      expect(filtered(withFees, { ppmin: 17_000 })).toBe('E');
    });

    it('leaves out a listing without the value only once a bound is set', () => {
      expect(filtered(rows, {})).toBe('A B C D');
      expect(filtered(rows, { pmin: 0 })).toBe('A B C');
      expect(filtered(rows, { amax: 1000 })).toBe('A B C');
      expect(filtered(rows, { ppmin: 1 })).toBe('A B C');
    });

    it('filters by area and by price per m²', () => {
      expect(filtered(rows, { amin: 50, amax: 100 })).toBe('B');
      expect(filtered(rows, { ppmax: 20_000 })).toBe('B C');
      expect(filtered(rows, { ppmin: 20_000, ppmax: 22_500 })).toBe('A B');
    });
  });

  it('matches the chosen bedroom counts, with 5 meaning 5 or more', () => {
    const rows = [
      row('S', { bedrooms: 0 }),
      row('A', { bedrooms: 1 }),
      row('B', { bedrooms: 2 }),
      row('C', { bedrooms: 5 }),
      row('D', { bedrooms: 7 }),
      row('N', { bedrooms: null }),
    ];
    expect(filtered(rows, { beds: [2] })).toBe('B');
    expect(filtered(rows, { beds: [1, 2] })).toBe('A B');
    expect(filtered(rows, { beds: [5] })).toBe('C D');
    expect(filtered(rows, { beds: [5, 1] })).toBe('A C D');
    expect(filtered(rows, { beds: [] })).toBe('S A B C D N');
  });

  it('asks for at least so many bathrooms, leaving out the unknown', () => {
    const rows = [
      row('A', { bathrooms: 1 }),
      row('B', { bathrooms: 2 }),
      row('C', { bathrooms: 4 }),
      row('N', { bathrooms: null }),
    ];
    expect(filtered(rows, { baths: 2 })).toBe('B C');
    expect(filtered(rows, { baths: 1 })).toBe('A B C');
    expect(filtered(rows, { baths: null })).toBe('A B C N');
  });

  it('separates houses from apartments', () => {
    const rows = [row('A'), row('H', { property_type: 'house' }), row('B')];
    expect(filtered(rows, { type: 'house' })).toBe('H');
    expect(filtered(rows, { type: 'apartment' })).toBe('A B');
    expect(filtered(rows, { type: null })).toBe('A H B');
  });

  it('separates furnished from unfurnished, and neither holds the unknown', () => {
    const rows = [
      row('A', { furnished: true }),
      row('B', { furnished: false }),
      row('N', { furnished: null }),
    ];
    expect(filtered(rows, { furn: 'yes' })).toBe('A');
    expect(filtered(rows, { furn: 'no' })).toBe('B');
    expect(filtered(rows, { furn: null })).toBe('A B N');
  });

  it('keeps the new ones: listed now, with a known date of three days ago at most', () => {
    const published = { listed_date_source: 'published' as const };
    const rows = [
      row('A', { ...published, days_on_market: 0 }),
      row('B', { listed_date_source: 'first_seen', days_on_market: 3 }),
      row('C', { ...published, days_on_market: 4 }),
      row('U', { listed_date_source: 'unknown', days_on_market: null }),
      row('V', { listed_date_source: 'unknown', days_on_market: 1 }),
      // A favourite the portal dropped the day after: it shows in its view, and is not new.
      row('E', { ...published, days_on_market: 1, delisted_at: '2026-12-03T08:12:03' }),
    ];
    expect(filtered(rows, { fresh: true })).toBe('A B');
    expect(filtered(rows, { fresh: false })).toBe('A B C U V');
    // Next to the range of days both hold.
    expect(filtered(rows, { fresh: true, dmin: 1 })).toBe('B');
    const marks: Marks = new Map([
      ['A', { status: 'favorite', note: null }],
      ['E', { status: 'favorite', note: null }],
    ]);
    const favourites = { ...NO_FILTERS, mine: 'fav' as const };
    expect(ids(applyFilters(rows, favourites, marks))).toBe('A E');
    expect(ids(applyFilters(rows, { ...favourites, fresh: true }, marks))).toBe('A');
    // What the tag New says is the same rule.
    expect(ids(rows.filter(isNew))).toBe('A B');
  });

  describe('days on market', () => {
    const rows = [
      row('A', { listed_date_source: 'published', days_on_market: 0 }),
      row('B', { listed_date_source: 'first_seen', days_on_market: 7 }),
      row('C', { listed_date_source: 'published', days_on_market: 8 }),
      row('U', { listed_date_source: 'unknown', days_on_market: null }),
      row('V', { listed_date_source: 'unknown', days_on_market: 1 }),
    ];

    it('includes both ends, like every range', () => {
      expect(filtered(rows, { dmax: 7 })).toBe('A B');
      expect(filtered(rows, { dmin: 7 })).toBe('B C');
      expect(filtered(rows, { dmin: 1, dmax: 7 })).toBe('B');
      expect(filtered(rows, { dmin: 8, dmax: 8 })).toBe('C');
      expect(filtered(rows, { dmax: 90 })).toBe('A B C');
    });

    it('never matches a listing without a known date once a bound is set', () => {
      expect(filtered(rows, {})).toBe('A B C U V');
      expect(filtered(rows, { dmin: 0 })).toBe('A B C');
      expect(filtered(rows, { dmax: 1 })).toBe('A');
      expect(filtered(rows, { dmin: 0, dmax: 1000 })).toBe('A B C');
    });

    it('counts the listings without a known date that the other filters keep', () => {
      expect(countUndated(rows, NO_FILTERS, NO_MARKS)).toBe(2);
      expect(countUndated(rows, { ...NO_FILTERS, dmax: 7 }, NO_MARKS)).toBe(2);
      const some = [...rows, row('W', { listed_date_source: 'unknown', bedrooms: 4 })];
      expect(countUndated(some, { ...NO_FILTERS, dmax: 7, beds: [4] }, NO_MARKS)).toBe(1);
    });

    it('gives the slider and its bars only the days of the listings with a date', () => {
      expect(rangeValues(rows, 'days')).toEqual([0, 7, 8]);
      // The ends are fixed, not measured: three months, one day to a step.
      expect(rangeDomains(rows, 'rent').days).toEqual({ min: 0, max: 90, step: 1 });
    });
  });

  it('hides outliers until they are asked for', () => {
    const rows = [row('A'), row('O', { bedrooms: 140 }), row('P', { price_uf: 18_850 })];
    expect(filtered(rows, {})).toBe('A');
    expect(filtered(rows, { outl: true })).toBe('A O P');
    expect(countOutliers(rows, NO_FILTERS, NO_MARKS)).toBe(2);
    expect(countOutliers(rows, { ...NO_FILTERS, outl: true }, NO_MARKS)).toBe(2);
  });

  it('counts only the outliers the other filters keep', () => {
    const rows = [
      row('O', { bedrooms: 140, furnished: true }),
      row('P', { price_uf: 18_850, furnished: false }),
    ];
    expect(countOutliers(rows, { ...NO_FILTERS, furn: 'yes' }, NO_MARKS)).toBe(1);
  });

  it('keeps only the listings inside the drawn zone', () => {
    const zone = [
      { lat: -33.4, lon: -70.6 },
      { lat: -33.4, lon: -70.5 },
      { lat: -33.5, lon: -70.5 },
      { lat: -33.5, lon: -70.6 },
    ];
    const rows = [listing('IN', -33.45, -70.55), listing('OUT', -33.39, -70.55)];
    expect(filtered(rows, { zone })).toBe('IN');
    expect(filtered(rows, { zone: null })).toBe('IN OUT');
  });

  it('combines filters: a listing must pass them all', () => {
    const rows = [
      row('A', { bedrooms: 2, furnished: true, total_clp: 1_200_000 }),
      row('B', { bedrooms: 2, furnished: false, total_clp: 1_200_000 }),
      row('C', { bedrooms: 3, furnished: true, total_clp: 1_200_000 }),
      row('D', { bedrooms: 2, furnished: true, total_clp: 2_500_000 }),
    ];
    expect(filtered(rows, { beds: [2], furn: 'yes', pmax: 2_000_000 })).toBe('A');
  });

  it('can leave one control out, for the histogram behind its slider', () => {
    const rows = [
      row('A', { bedrooms: 2, total_clp: 1_000_000 }),
      row('B', { bedrooms: 2, total_clp: 3_000_000 }),
      row('C', { bedrooms: 4, total_clp: 1_000_000 }),
    ];
    const filters = { ...NO_FILTERS, beds: [2 as const], pmax: 2_000_000 };
    expect(ids(applyFilters(rows, filters, NO_MARKS))).toBe('A');
    expect(ids(applyFilters(rows, filters, NO_MARKS, 'price'))).toBe('A B');
    expect(ids(applyFilters(rows, filters, NO_MARKS, 'beds'))).toBe('A C');
  });
});

describe('the views of the marks', () => {
  const gone = '2026-12-03T08:12:03';
  const rows = [
    row('A'),
    row('F', { total_clp: 2_000_000 }),
    row('N'),
    row('D'),
    row('GF', { delisted_at: gone }),
    row('GN', { delisted_at: gone, total_clp: 2_000_000 }),
    row('G', { delisted_at: gone }),
    row('O', { bedrooms: 140 }),
  ];
  const marks: Marks = new Map([
    ['F', { status: 'favorite', note: null }],
    ['N', { status: null, note: 'Visit on Saturday' }],
    ['D', { status: 'discarded', note: null }],
    ['GF', { status: 'favorite', note: null }],
    ['GN', { status: null, note: 'Ask again in March' }],
    ['O', { status: 'discarded', note: null }],
  ]);
  const shown = (filters: Partial<Filters>) =>
    ids(applyFilters(rows, { ...NO_FILTERS, ...filters }, marks));

  it('shows the listed ones that were not discarded when no view is chosen', () => {
    expect(shown({})).toBe('A F N');
    expect(ids(applyFilters(rows, NO_FILTERS, NO_MARKS))).toBe('A F N D');
  });

  it('shows each view, with the listings no longer listed where the view keeps them', () => {
    expect(shown({ mine: 'fav' })).toBe('F GF');
    expect(shown({ mine: 'noted' })).toBe('N GN');
    expect(shown({ mine: 'discarded' })).toBe('D');
    expect(shown({ mine: 'all' })).toBe('A F N D GF GN');
    expect(shown({ mine: 'all', outl: true })).toBe('A F N D GF GN O');
  });

  it('combines a view with the other filters', () => {
    expect(shown({ mine: 'fav', pmax: 1_500_000 })).toBe('GF');
    expect(shown({ mine: 'noted', pmin: 1_500_000 })).toBe('GN');
  });

  it('counts the discarded listings the everyday view hides, among those the filters keep', () => {
    // The discarded outlier is hidden as an outlier until those are shown.
    expect(countDiscarded(rows, NO_FILTERS, marks)).toBe(1);
    expect(countDiscarded(rows, { ...NO_FILTERS, outl: true }, marks)).toBe(2);
    expect(countDiscarded(rows, { ...NO_FILTERS, beds: [3] }, marks)).toBe(0);
    expect(countDiscarded(rows, { ...NO_FILTERS, mine: 'all' }, marks)).toBe(0);
    expect(countDiscarded(rows, NO_FILTERS, NO_MARKS)).toBe(0);
  });

  it('counts the outliers of the view', () => {
    expect(countOutliers(rows, NO_FILTERS, marks)).toBe(0);
    expect(countOutliers(rows, { ...NO_FILTERS, mine: 'discarded' }, marks)).toBe(1);
  });

  it('says what a view is about, before the other filters', () => {
    // Every listed one for the everyday view: the discarded and the outliers too.
    expect(ids(viewBase(rows, marks, null))).toBe('A F N D O');
    expect(ids(viewBase(rows, marks, 'fav'))).toBe('F GF');
    expect(ids(viewBase(rows, marks, 'noted'))).toBe('N GN');
    expect(ids(viewBase(rows, marks, 'discarded'))).toBe('D O');
    expect(ids(viewBase(rows, marks, 'all'))).toBe('A F N D GF GN O');
  });

  it('measures the sliders on the listed ones only', () => {
    // A kept listing far dearer than the listed ones: it must not stretch the price slider,
    // which the same listing does while it is listed.
    const dear = { total_clp: 9_000_000 };
    const listed = rows.filter((item) => item.delisted_at === null);
    expect(rangeDomains([...rows, row('GX', { ...dear, delisted_at: gone })], 'rent')).toEqual(
      rangeDomains(listed, 'rent'),
    );
    expect(rangeDomains([...rows, row('X', dear)], 'rent').price).not.toEqual(
      rangeDomains(listed, 'rent').price,
    );
  });
});

describe('activeGroups', () => {
  it('finds nothing set at the start', () => {
    expect(activeGroups(NO_FILTERS)).toEqual([]);
    expect(activeGroups({ ...NO_FILTERS, q: '  ' })).toEqual([]);
  });

  it('lists what is set in the order of the controls, a range once', () => {
    const filters: Filters = {
      ...NO_FILTERS,
      zone: [
        { lat: 0, lon: 0 },
        { lat: 0, lon: 1 },
        { lat: 1, lon: 1 },
      ],
      outl: true,
      dmax: 7,
      pmin: 1,
      pmax: 2,
      q: 'terraza',
    };
    expect(activeGroups(filters)).toEqual(['q', 'price', 'days', 'outl', 'zone']);
    expect(activeGroups({ ...NO_FILTERS, dmin: 0 })).toEqual(['days']);
    expect(activeGroups({ ...NO_FILTERS, mine: 'fav', fresh: true })).toEqual(['fresh', 'mine']);
    expect(activeGroups({ ...NO_FILTERS, mine: 'all', outl: true })).toEqual(['mine', 'outl']);
  });

  it('lists every group once, in their order', () => {
    const all: Filters = {
      q: 'x',
      type: 'house',
      pmin: 1,
      pmax: 2,
      // The money of the price is no group of its own.
      cur: 'uf',
      beds: [1],
      baths: 2,
      amin: 3,
      amax: 4,
      ppmin: 5,
      ppmax: 6,
      furn: 'yes',
      cut: 5,
      dmin: 7,
      dmax: 30,
      fresh: true,
      mine: 'fav',
      outl: true,
      zone: [
        { lat: 0, lon: 0 },
        { lat: 0, lon: 1 },
        { lat: 1, lon: 1 },
      ],
    };
    expect(activeGroups(all)).toEqual([...FILTER_GROUPS]);
  });
});

describe('choiceCounts', () => {
  const rows = [
    row('A', { bedrooms: 1, bathrooms: 1, furnished: true }),
    row('B', { bedrooms: 2, bathrooms: 2, furnished: false }),
    row('C', { bedrooms: 2, bathrooms: 3, furnished: null }),
    row('D', { bedrooms: 6, bathrooms: 4, property_type: 'house' }),
    row('E', { bedrooms: null, bathrooms: null }),
  ];
  const counts = (filters: Partial<Filters>) =>
    choiceCounts(rows, { ...NO_FILTERS, ...filters }, NO_MARKS);

  it('counts what is behind each choice, the last bedrooms and every bathrooms "or more"', () => {
    expect(counts({})).toMatchObject({
      type: [4, 1],
      beds: [1, 2, 0, 0, 1],
      baths: [4, 3, 2, 1],
    });
    expect(counts({}).furn[0]).toBe(1);
  });

  it('counts the price cuts that reach each step, as the filter keeps them', () => {
    const cuts = [
      row('A', { drop_from_peak_pct: -0.4 }),
      row('B', { drop_from_peak_pct: -1 }),
      row('C', { drop_from_peak_pct: -5 }),
      row('D', { drop_from_peak_pct: -12.3 }),
      row('E', { drop_from_peak_pct: -30, is_project: true }),
    ];
    expect(choiceCounts(cuts, NO_FILTERS, NO_MARKS).cut).toEqual([3, 2, 1]);
    expect(filtered(cuts, { cut: 1 })).toBe('B C D');
    expect(filtered(cuts, { cut: 5 })).toBe('C D');
    expect(filtered(cuts, { cut: 10 })).toBe('D');
  });

  it('leaves the choices of a filter as they are when that filter is set', () => {
    expect(counts({ beds: [2] }).beds).toEqual(counts({}).beds);
    expect(counts({ type: 'house' }).type).toEqual([4, 1]);
  });

  it('counts among what the other filters keep', () => {
    expect(counts({ beds: [2] })).toMatchObject({ type: [2, 0], baths: [2, 2, 1, 0] });
    expect(counts({ type: 'house' }).beds).toEqual([0, 0, 0, 0, 1]);
  });

  it('counts the new ones by the rule of their tag', () => {
    const dated = [
      row('N', { days_on_market: 1, listed_date_source: 'published' }),
      row('O', { days_on_market: 40, listed_date_source: 'published' }),
    ];
    expect(choiceCounts(dated, NO_FILTERS, NO_MARKS).fresh).toBe(dated.filter(isNew).length);
    expect(dated.filter(isNew).map(({ id }) => id)).toEqual(['N']);
  });
});

describe('rangeDomain', () => {
  it('is null without values', () => {
    expect(rangeDomain([], 50_000)).toBeNull();
  });

  it('spans the 1st to the 99th percentile in whole steps', () => {
    // 0, 10.000, …, 2.000.000 and one absurd value: the top is near the 99th percentile.
    const values = [...Array.from({ length: 201 }, (_, index) => index * 10_000), 90_000_000];
    expect(rangeDomain(values, 50_000)).toEqual({ min: 0, max: 2_000_000, step: 50_000 });
  });

  it('widens the ends outward to the step', () => {
    const values = Array.from({ length: 101 }, (_, index) => 38 + index * 3);
    // p1 = 41, p99 = 335
    expect(rangeDomain(values, 5)).toEqual({ min: 40, max: 335, step: 5 });
  });

  it('never has ends that touch', () => {
    expect(rangeDomain([70, 70, 70], 5)).toEqual({ min: 70, max: 75, step: 5 });
  });
});

describe('rangeDomains', () => {
  it('measures the sliders on the listings that are not outliers', () => {
    const dated = { listed_date_source: 'published' as const };
    const rows = [
      row('A', {
        ...dated,
        area_m2: 40,
        total_clp: 800_000,
        total_clp_per_m2: 20_000,
        days_on_market: 3,
      }),
      row('B', {
        ...dated,
        area_m2: 90,
        total_clp: 1_900_000,
        total_clp_per_m2: 21_111,
        days_on_market: 45,
      }),
      // 19.356 m²: an outlier, which would stretch the track of the area out of use.
      row('C', {
        ...dated,
        area_m2: 19_356,
        total_clp: 60_000_000,
        total_clp_per_m2: 3_100,
        days_on_market: 900,
      }),
    ];
    expect(rangeDomains(rows, 'rent')).toEqual({
      price: { min: 800_000, max: 1_900_000, step: 50_000 },
      area: { min: 40, max: 90, step: 5 },
      ppm2: { min: 20_000, max: 21_500, step: 500 },
      days: { min: 0, max: 90, step: 1 },
    });
  });

  it('goes in steps of UF for the sales', () => {
    const sale = { operation: 'sale' as const };
    const rows = [
      row('A', { ...sale, area_m2: 96, price_uf: 8_223.51, price_uf_per_m2: 85.662 }),
      row('B', { ...sale, area_m2: 410, price_uf: 49_870, price_uf_per_m2: 121.634 }),
    ];
    expect(rangeDomains(rows, 'sale')).toEqual({
      price: { min: 8_500, max: 49_500, step: 250 },
      area: { min: 95, max: 410, step: 5 },
      ppm2: { min: 86, max: 122, step: 1 },
      days: null,
    });
  });

  it('measures the price in the other money at the UF of today, with steps of its own', () => {
    const rents = [row('A', { total_clp: 800_000 }), row('B', { total_clp: 1_900_000 })];
    // UF 20 and UF 47,5.
    expect(rangeDomains(rents, 'rent', 'uf', 40_000).price).toEqual({ min: 20, max: 48, step: 1 });
    expect(rangeDomains(rents, 'rent', 'uf', null).price).toBeNull();
    expect(rangeDomains(rents, 'rent', 'clp', null).price).toEqual({
      min: 800_000,
      max: 1_900_000,
      step: 50_000,
    });
    const sales = [
      row('C', { operation: 'sale', price_uf: 8_223.51 }),
      row('D', { operation: 'sale', price_uf: 49_870 }),
    ];
    expect(rangeDomains(sales, 'sale', 'clp', 40_000).price).toEqual({
      min: 340_000_000,
      max: 1_980_000_000,
      step: 10_000_000,
    });
  });

  it('has no slider for a column without values', () => {
    const rows = [row('A', { area_m2: null, total_clp_per_m2: null })];
    expect(rangeDomains(rows, 'rent')).toEqual({
      price: { min: 1_000_000, max: 1_050_000, step: 50_000 },
      area: null,
      ppm2: null,
      days: null,
    });
  });
});

describe('the price in the other money', () => {
  const UF = 41_467.45;

  it('is read in the mode’s own at the UF of today, unrounded', () => {
    const rent = { ...NO_FILTERS, cur: 'uf' as const, pmin: 20, pmax: 30 };
    expect(inOwnMoney(rent, 'rent', 40_000)).toEqual({
      ...NO_FILTERS,
      pmin: 800_000,
      pmax: 1_200_000,
    });
    const sale = { ...NO_FILTERS, cur: 'clp' as const, pmax: 400_000_000 };
    expect(inOwnMoney(sale, 'sale', 40_000)).toEqual({ ...NO_FILTERS, pmax: 10_000 });
    const rows = [row('A', { total_clp: 1_000_000 }), row('B', { total_clp: 1_300_000 })];
    expect(ids(applyFilters(rows, inOwnMoney(rent, 'rent', 40_000), NO_MARKS))).toBe('A');
  });

  it('lets every listing through without the UF, and changes nothing in the own money', () => {
    const rent = { ...NO_FILTERS, cur: 'uf' as const, pmin: 20 };
    expect(inOwnMoney(rent, 'rent', null)).toEqual(NO_FILTERS);
    const own = { ...NO_FILTERS, pmin: 800_000 };
    expect(inOwnMoney(own, 'rent', 40_000)).toBe(own);
  });

  it('is refused by the checks until it is read in the own money', () => {
    const rent = { ...NO_FILTERS, cur: 'uf' as const, pmin: 20 };
    expect(() => applyFilters([row('A')], rent, NO_MARKS)).toThrow(/inOwnMoney/);
    // Without bounds the money says nothing.
    expect(ids(applyFilters([row('A')], { ...NO_FILTERS, cur: 'uf' }, NO_MARKS))).toBe('A');
  });

  it('takes the bounds along when the money changes, rounded, and back again', () => {
    const inUf = priceInMoney({ cur: null, pmin: 1_200_000, pmax: null }, 'rent', 'uf', UF);
    expect(inUf).toEqual({ cur: 'uf', pmin: 29, pmax: null });
    expect(priceInMoney(inUf, 'rent', 'clp', UF)).toEqual({
      cur: null,
      pmin: 1_200_000,
      pmax: null,
    });
    expect(priceInMoney({ cur: null, pmin: 4_000, pmax: 9_000 }, 'sale', 'clp', UF)).toEqual({
      cur: 'clp',
      pmin: 165_870_000,
      pmax: 373_210_000,
    });
    // Without the UF they cannot be taken: they go.
    expect(priceInMoney({ cur: null, pmin: 4_000, pmax: null }, 'sale', 'clp', null)).toEqual({
      cur: 'clp',
      pmin: null,
      pmax: null,
    });
  });
});

describe('rangeValues and histogram', () => {
  it('collects the column of the listings that have it', () => {
    const rows = [
      row('A', { area_m2: 40 }),
      row('B', { area_m2: null }),
      row('C', { area_m2: 90 }),
    ];
    expect(rangeValues(rows, 'area')).toEqual([40, 90]);
    expect(rangeValues(rows, 'price')).toEqual([1_000_000, 1_000_000, 1_000_000]);
  });

  it('counts the values of each slice, the top end included in the last', () => {
    const domain = { min: 0, max: 100, step: 5 };
    expect(histogram([0, 10, 24, 25, 60, 99, 100], domain, 4)).toEqual([3, 1, 1, 2]);
  });

  it('counts values beyond an end in the slice at that end', () => {
    const domain = { min: 100, max: 200, step: 10 };
    expect(histogram([5, 100, 150, 900], domain, 2)).toEqual([2, 2]);
  });

  it('is all zeros without values', () => {
    expect(histogram([], { min: 0, max: 10, step: 1 }, 3)).toEqual([0, 0, 0]);
  });
});
