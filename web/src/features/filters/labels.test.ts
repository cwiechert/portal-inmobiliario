import { describe, expect, it } from 'vitest';
import { boundTextAlone, rangeText } from './labels';

describe('rangeText', () => {
  it('names both ends, one end, or none', () => {
    expect(rangeText('price', 1_000_000, 2_000_000, 'rent')).toBe('$1.000.000 to $2.000.000');
    expect(rangeText('price', 1_000_000, null, 'rent')).toBe('from $1.000.000');
    expect(rangeText('price', null, 2_000_000, 'rent')).toBe('up to $2.000.000');
    expect(rangeText('price', null, null, 'rent')).toBe('Any');
  });

  it('writes each range in its own unit; the name of the price per m² has it already', () => {
    expect(rangeText('area', 50, 90, 'rent')).toBe('50 m² to 90 m²');
    expect(rangeText('ppm2', null, 20_000, 'rent')).toBe('up to $20.000');
    expect(rangeText('price', 0, null, 'rent')).toBe('from $0');
    expect(rangeText('days', 3, 30, 'rent')).toBe('3 days to 30 days');
    expect(rangeText('days', null, 1, 'rent')).toBe('up to 1 day');
  });

  it('writes the prices of a sale in UF', () => {
    expect(rangeText('price', 8_000, 12_500, 'sale')).toBe('UF 8.000 to UF 12.500');
    expect(rangeText('ppm2', null, 85, 'sale')).toBe('up to UF 85');
    expect(rangeText('area', 50, null, 'sale')).toBe('from 50 m²');
  });

  it('says that the price per m² colours the map while it filters nothing', () => {
    expect(rangeText('ppm2', null, null, 'rent')).toBe('Any · colours the map');
  });
});

describe('boundTextAlone', () => {
  it('says a bound away from the name of its range', () => {
    expect(boundTextAlone('ppm2', 20_000, 'rent')).toBe('$20.000/m²');
    expect(boundTextAlone('ppm2', 85, 'sale')).toBe('UF 85/m²');
    expect(boundTextAlone('price', 8_000, 'sale')).toBe('UF 8.000');
    expect(boundTextAlone('days', 1, 'rent')).toBe('1 day');
    expect(boundTextAlone('days', 1_000, 'rent')).toBe('1.000 days');
  });
});
