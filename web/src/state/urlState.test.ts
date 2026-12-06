import { describe, expect, it } from 'vitest';
import { clampPage, historyModeForSelection, serializeUrlState, urlParsers } from './urlState';

describe('clampPage', () => {
  it('keeps the page between the first and the last', () => {
    expect(clampPage(1, 1987, 100)).toBe(1);
    expect(clampPage(20, 1987, 100)).toBe(20);
    expect(clampPage(21, 1987, 100)).toBe(20);
    expect(clampPage(0, 1987, 100)).toBe(1);
    expect(clampPage(-4, 1987, 100)).toBe(1);
  });

  it('shows page 1 when there are no rows', () => {
    expect(clampPage(5, 0, 100)).toBe(1);
  });
});

describe('URL parsers', () => {
  it('reads the view, falling back to the map for anything unknown', () => {
    expect(urlParsers.v.parse('table')).toBe('table');
    expect(urlParsers.v.parse('map')).toBe('map');
    expect(urlParsers.v.parse('grid')).toBeNull(); // then the default applies
    expect(urlParsers.v.defaultValue).toBe('map');
  });

  it('round-trips a selection', () => {
    const search = serializeUrlState({ v: 'table', id: 'MLC1525161537' });
    expect(search).toBe('?v=table&id=MLC1525161537');
    const params = new URLSearchParams(search);
    expect(urlParsers.v.parse(params.get('v') ?? '')).toBe('table');
    expect(urlParsers.id.parse(params.get('id') ?? '')).toBe('MLC1525161537');
  });

  it('leaves default and empty values out of the URL', () => {
    expect(serializeUrlState({ v: 'map', id: null, loc: null })).toBe('');
  });

  it('treats a blank id or location as absent', () => {
    expect(urlParsers.id.parse('')).toBeNull();
    expect(urlParsers.id.parse(' ')).toBeNull();
    expect(urlParsers.loc.parse('')).toBeNull();
    expect(urlParsers.id.parse('MLC-1')).toBe('MLC-1');
  });

  it('reads the page, defaulting to the first', () => {
    expect(urlParsers.p.parse('3')).toBe(3);
    expect(urlParsers.p.parse('abc')).toBeNull();
    expect(urlParsers.p.defaultValue).toBe(1);
    expect(serializeUrlState({ p: 1 })).toBe('');
    expect(serializeUrlState({ p: 2 })).toBe('?p=2');
  });

  it('keeps a location key readable', () => {
    expect(serializeUrlState({ loc: '-33.411000,-70.565000' })).toBe('?loc=-33.411000,-70.565000');
  });
});

describe('filters in the URL', () => {
  const read = (search: string) => {
    const params = new URLSearchParams(search);
    return Object.fromEntries(
      Object.entries(urlParsers).flatMap(([key, parser]) => {
        const text = params.get(key);
        const value = text === null ? null : parser.parse(text);
        return value === null ? [] : [[key, value]];
      }),
    );
  };

  it('writes every filter and the order, and reads the same view back', () => {
    const view = {
      q: 'terraza ñuñoa',
      pmin: 1_000_000,
      pmax: 2_500_000,
      beds: [2, 3, 5] as (1 | 2 | 3 | 4 | 5)[],
      baths: 2 as const,
      amin: 50,
      amax: 120,
      ppmin: 12_000,
      ppmax: 25_000,
      furn: 'yes' as const,
      dmin: 3,
      dmax: 30,
      outl: true,
      zone: [
        { lat: -33.4, lon: -70.6 },
        { lat: -33.4, lon: -70.5 },
        { lat: -33.5, lon: -70.55 },
      ],
      sort: 'total_clp.asc' as const,
    };
    const search = serializeUrlState(view);
    expect(read(search)).toEqual(view);
  });

  it('keeps the address readable', () => {
    expect(serializeUrlState({ beds: [2, 3], pmax: 2_000_000, sort: 'area_m2.desc' })).toBe(
      '?sort=area_m2.desc&pmax=2000000&beds=2,3',
    );
    expect(
      serializeUrlState({
        zone: [
          { lat: -33.4, lon: -70.6 },
          { lat: -33.4, lon: -70.5 },
          { lat: -33.5, lon: -70.55 },
        ],
      }),
    ).toBe('?zone=-33.40000,-70.60000~-33.40000,-70.50000~-33.50000,-70.55000');
  });

  it('leaves out whatever is not set', () => {
    expect(
      serializeUrlState({ q: '', beds: [], outl: false, sort: 'listed_date.desc', pmin: null }),
    ).toBe('');
  });

  it('reads a bound only from plain digits', () => {
    expect(urlParsers.pmin.parse('1500000')).toBe(1_500_000);
    expect(urlParsers.pmin.parse('0')).toBe(0);
    expect(urlParsers.pmin.parse('')).toBeNull();
    expect(urlParsers.pmin.parse('-5')).toBeNull();
    expect(urlParsers.pmin.parse('1.5')).toBeNull();
    expect(urlParsers.pmin.parse('1e6')).toBeNull();
    expect(urlParsers.amax.parse('abc')).toBeNull();
  });

  it('drops values a control does not offer', () => {
    expect(urlParsers.beds.parse('2,9,x,4')).toEqual([2, 4]);
    expect(urlParsers.baths.parse('7')).toBeNull();
    expect(urlParsers.furn.parse('maybe')).toBeNull();
    expect(urlParsers.dmax.parse('a week')).toBeNull();
    expect(urlParsers.sort.parse('id.asc')).toBeNull();
    expect(urlParsers.sort.defaultValue).toBe('listed_date.desc');
    // The orders by price were named after the rent before the price took in the building
    // fees: an address from then opens with the default order.
    expect(urlParsers.sort.parse('price_clp.asc')).toBeNull();
    expect(urlParsers.sort.parse('price_clp_per_m2.desc')).toBeNull();
    expect(urlParsers.sort.parse('total_clp.asc')).toBe('total_clp.asc');
    expect(urlParsers.zone.parse('-33.4,-70.6~-33.4,-70.5')).toBeNull();
  });
});

describe('the days on market in the URL', () => {
  it('are two bounds in plain digits, like every range', () => {
    expect(urlParsers.dmin.parse('3')).toBe(3);
    expect(urlParsers.dmax.parse('0')).toBe(0);
    expect(urlParsers.dmin.parse('-1')).toBeNull();
    expect(serializeUrlState({ dmin: 3, dmax: 30 })).toBe('?dmin=3&dmax=30');
    expect(serializeUrlState({ dmin: null, dmax: 7 })).toBe('?dmax=7');
  });

  it('no longer reads the `age` of the list it replaced: an old address opens without it', () => {
    expect(Object.keys(urlParsers)).not.toContain('age');
  });
});

describe('historyModeForSelection', () => {
  const closed = { id: null, loc: null };

  it('pushes when the panel opens from closed', () => {
    expect(historyModeForSelection(closed, { id: 'A', loc: null })).toBe('push');
    expect(historyModeForSelection(closed, { id: null, loc: 'L' })).toBe('push');
  });

  it('replaces when moving between listings or locations', () => {
    expect(historyModeForSelection({ id: 'A', loc: null }, { id: 'B', loc: null })).toBe('replace');
    expect(historyModeForSelection({ id: null, loc: 'L' }, { id: 'A', loc: 'L' })).toBe('replace');
  });

  it('replaces when the panel closes', () => {
    expect(historyModeForSelection({ id: 'A', loc: null }, closed)).toBe('replace');
  });
});
