import { describe, expect, it } from 'vitest';
import { groupByLocation } from './locations';
import { membersByPrice, neighboursOf, selectedLocationKey } from './selection';
import { listing } from './testListing';

const rows = [
  listing('A', -33.4, -70.6),
  listing('B', -33.41, -70.56, { total_clp: 900_000 }),
  listing('C', -33.41, -70.56, { price_clp: null, total_clp: null }),
  listing('D', -33.41, -70.56, { total_clp: 700_000 }),
  listing('E', -33.41, -70.56, { total_clp: 700_000 }),
];
const byId = new Map(rows.map((row) => [row.id, row]));

describe('selectedLocationKey', () => {
  it('is the open location', () => {
    expect(selectedLocationKey({ id: 'A', loc: '-33.410000,-70.560000' }, byId)).toBe(
      '-33.410000,-70.560000',
    );
  });

  it('is the location of the open listing', () => {
    expect(selectedLocationKey({ id: 'A', loc: null }, byId)).toBe('-33.400000,-70.600000');
  });

  it('is null when nothing is open or the listing is unknown', () => {
    expect(selectedLocationKey({ id: null, loc: null }, byId)).toBeNull();
    expect(selectedLocationKey({ id: 'gone', loc: null }, byId)).toBeNull();
  });
});

describe('membersByPrice', () => {
  it('orders cheapest first, by id on a tie, without a price last', () => {
    const building = groupByLocation(rows)[1];
    expect(membersByPrice(building, byId).map((row) => row.id)).toEqual(['D', 'E', 'B', 'C']);
  });

  it('goes by the rent plus the building fees', () => {
    // F has the lowest rent of the building, and with its fees the highest price.
    const withFees = [
      ...rows,
      listing('F', -33.41, -70.56, {
        price_clp: 650_000,
        common_expenses_clp: 300_000,
        total_clp: 950_000,
      }),
    ];
    const building = groupByLocation(withFees)[1];
    const all = new Map(withFees.map((row) => [row.id, row]));
    expect(membersByPrice(building, all).map((row) => row.id)).toEqual(['D', 'E', 'B', 'F', 'C']);
  });

  it('is empty for a missing location', () => {
    expect(membersByPrice(undefined, byId)).toEqual([]);
  });
});

describe('neighboursOf', () => {
  const ids = ['A', 'B', 'C'];

  it('gives the position from 1 and both neighbours', () => {
    expect(neighboursOf(ids, 'B')).toEqual({ position: 2, total: 3, previous: 'A', next: 'C' });
  });

  it('has no previous at the start and no next at the end', () => {
    expect(neighboursOf(ids, 'A')?.previous).toBeNull();
    expect(neighboursOf(ids, 'C')?.next).toBeNull();
  });

  it('is null for an id that is not in the list', () => {
    expect(neighboursOf(ids, 'Z')).toBeNull();
  });
});
