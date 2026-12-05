import { describe, expect, it } from 'vitest';
import { type Filters, NO_FILTERS } from '@/domain/filters';
import { bedsText, filterChips, rangeText } from './labels';

const labels = (filters: Partial<Filters>) =>
  filterChips({ ...NO_FILTERS, ...filters }).map((chip) => chip.label);

describe('rangeText', () => {
  it('names both ends, one end, or none', () => {
    expect(rangeText('price', 1_000_000, 2_000_000)).toBe('$1.000.000 to $2.000.000');
    expect(rangeText('price', 1_000_000, null)).toBe('from $1.000.000');
    expect(rangeText('price', null, 2_000_000)).toBe('up to $2.000.000');
    expect(rangeText('price', null, null)).toBe('Any');
  });

  it('writes each range in its own unit', () => {
    expect(rangeText('area', 50, 90)).toBe('50 m² to 90 m²');
    expect(rangeText('ppm2', null, 20_000)).toBe('up to $20.000/m²');
    expect(rangeText('price', 0, null)).toBe('from $0');
  });
});

describe('bedsText', () => {
  it('lists the counts in order, each once, with a plus on the last', () => {
    expect(bedsText([3, 2])).toBe('2, 3');
    expect(bedsText([5, 1, 5])).toBe('1, 5+');
    expect(bedsText([])).toBe('');
  });
});

describe('filterChips', () => {
  it('has no chip while nothing is set', () => {
    expect(filterChips(NO_FILTERS)).toEqual([]);
  });

  it('describes every filter that is set, in the order of the bar', () => {
    expect(
      labels({
        zone: [
          { lat: -33.4, lon: -70.6 },
          { lat: -33.4, lon: -70.5 },
          { lat: -33.5, lon: -70.55 },
        ],
        outl: true,
        age: 7,
        furn: 'no',
        ppmax: 20_000,
        amin: 50,
        amax: 90,
        baths: 2,
        beds: [3, 2],
        pmax: 2_000_000,
        q: '  terraza ',
      }),
    ).toEqual([
      'Text: terraza',
      'Price: up to $2.000.000',
      'Bedrooms: 2, 3',
      'Bathrooms: 2+',
      'Area: 50 m² to 90 m²',
      'Price per m²: up to $20.000/m²',
      'Unfurnished',
      'Listed in the last 7 days',
      'Outliers shown',
      'Zone drawn on the map',
    ]);
  });

  it('says which group each chip clears', () => {
    expect(filterChips({ ...NO_FILTERS, pmin: 1, furn: 'yes' })).toEqual([
      { group: 'price', label: 'Price: from $1' },
      { group: 'furn', label: 'Furnished' },
    ]);
  });
});
