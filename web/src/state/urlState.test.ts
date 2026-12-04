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
