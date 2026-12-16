import { describe, expect, it } from 'vitest';
import {
  bestOf,
  cleanPicks,
  letterAt,
  letterOf,
  letterPoints,
  MOST_COMPARED,
  specRows,
  togglePick,
} from './compare';

describe('the picks', () => {
  it('have the letters from A to D, in the order they were made', () => {
    expect([0, 1, 2, 3].map(letterAt)).toEqual(['A', 'B', 'C', 'D']);
    expect(letterOf(['x', 'y'], 'y')).toBe('B');
    expect(letterOf(['x', 'y'], 'z')).toBeNull();
  });

  it('take a listing, let go of it, and have room for four', () => {
    expect(togglePick(['x'], 'y')).toEqual(['x', 'y']);
    expect(togglePick(['x', 'y'], 'x')).toEqual(['y']);
    const full = ['a', 'b', 'c', 'd'];
    expect(full).toHaveLength(MOST_COMPARED);
    expect(togglePick(full, 'e')).toBeNull();
    expect(togglePick(full, 'b')).toEqual(['a', 'c', 'd']);
  });

  it('are read from an address each once, and no more than four', () => {
    expect(cleanPicks(['x', 'y', 'x'])).toEqual(['x', 'y']);
    expect(cleanPicks(['a', 'b', 'c', 'd', 'e'])).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('bestOf', () => {
  it('finds the lowest or the highest, also when two share it', () => {
    expect([...bestOf([3, 1, 2], 'lowest')]).toEqual([1]);
    expect([...bestOf([3, 1, 2], 'highest')]).toEqual([0]);
    expect([...bestOf([1, 2, 1], 'lowest')]).toEqual([0, 2]);
  });

  it('leaves out what is not known', () => {
    expect([...bestOf([null, 5, 4], 'lowest')]).toEqual([2]);
  });

  it('has no best among equals, nor of a single figure', () => {
    expect(bestOf([2, 2], 'lowest').size).toBe(0);
    expect(bestOf([2, null], 'lowest').size).toBe(0);
    expect(bestOf([null, null], 'highest').size).toBe(0);
    expect(bestOf([], 'highest').size).toBe(0);
  });
});

describe('specRows', () => {
  const a = [
    ['Superficie útil', '70 m²'],
    ['Bodegas', '1'],
    ['Cocina', 'Sí'],
    ['Orientación', 'N'],
  ] as const;
  const b = [
    ['Superficie útil', '80 m²'],
    ['Cocina', 'Sí '],
    ['Bodegas', '0'],
    ['Gimnasio', 'Sí'],
    ['Orientación', 'N'],
  ] as const;

  it('parts what tells the listings apart from what is the same, in the order of the page', () => {
    expect(specRows([a, b], ['Superficie útil'])).toEqual({
      differ: [
        { name: 'Bodegas', texts: ['1', '0'] },
        // Not stated is not the same as stated.
        { name: 'Gimnasio', texts: [null, 'Sí'] },
      ],
      same: [
        { name: 'Cocina', texts: ['Sí', 'Sí'] },
        { name: 'Orientación', texts: ['N', 'N'] },
      ],
    });
  });

  it('does not count a page that is not there as one that states nothing', () => {
    const { differ, same } = specRows([a, null, b], ['Superficie útil']);
    expect(differ.map(({ name }) => name)).toEqual(['Bodegas', 'Gimnasio']);
    expect(same[0]).toEqual({ name: 'Cocina', texts: ['Sí', null, 'Sí'] });
  });

  it('has nothing to call the same with one page alone', () => {
    const { differ, same } = specRows([a, null], []);
    expect(differ).toHaveLength(4);
    expect(same).toEqual([]);
  });

  it('leaves out a name without any text', () => {
    expect(specRows([[['Bodegas', ' ']], [['Bodegas', '']]], [])).toEqual({ differ: [], same: [] });
  });
});

describe('letterPoints', () => {
  it('puts the letters of listings that share a place on one point', () => {
    const tower = { lat: -33.41, lon: -70.58 };
    const { features } = letterPoints([tower, { lat: -33.4, lon: -70.57 }, undefined, tower]);
    expect(features.map(({ properties }) => properties.letters)).toEqual(['AD', 'B']);
    expect(features[0]?.geometry.coordinates).toEqual([-70.58, -33.41]);
  });
});
