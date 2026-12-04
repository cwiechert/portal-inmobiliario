import { describe, expect, it } from 'vitest';
import {
  formatArea,
  formatClp,
  formatCompactPrice,
  formatDate,
  formatDateShort,
  formatDistance,
  formatInteger,
  formatPct,
  formatPerM2,
  formatPrice,
  formatRate,
  formatUf,
  formatUsd,
} from './format';

// Characters that look like others are written as escapes: \u2212 is the minus sign and
// \u00b2 the superscript two. Every space in an expected string is a plain space (U+0020).

describe('prices', () => {
  it('formats pesos with thousands dots and no decimals', () => {
    expect(formatClp(1866000)).toBe('$1.866.000');
    expect(formatClp(9500)).toBe('$9.500');
    expect(formatClp(950)).toBe('$950');
  });

  it('formats UF with two decimals in full mode', () => {
    expect(formatUf(45, 'full')).toBe('UF 45,00');
    expect(formatUf(1234.5, 'full')).toBe('UF 1.234,50');
  });

  it('formats UF with at most one decimal in compact mode', () => {
    expect(formatUf(45.5, 'compact')).toBe('UF 45,5');
    expect(formatUf(45, 'compact')).toBe('UF 45');
  });

  it('formats dollars without decimals', () => {
    expect(formatUsd(3000)).toBe('US$3.000');
  });

  it('formats a price in the currency it was published in', () => {
    expect(formatPrice(1866000, 'CLP')).toBe('$1.866.000');
    expect(formatPrice(45, 'CLF')).toBe('UF 45,00');
    expect(formatPrice(3000, 'USD')).toBe('US$3.000');
  });

  it('formats exchange rates with cents and counts without decimals', () => {
    expect(formatRate(41467.45)).toBe('$41.467,45');
    expect(formatRate(950.1)).toBe('$950,10');
    expect(formatInteger(1987)).toBe('1.987');
    expect(formatInteger(50)).toBe('50');
  });

  it('formats compact prices', () => {
    expect(formatCompactPrice(1866000, 'clp')).toBe('$1,9M');
    expect(formatCompactPrice(2000000, 'clp')).toBe('$2M');
    expect(formatCompactPrice(950000, 'clp')).toBe('$950.000');
    expect(formatCompactPrice(45.5, 'uf')).toBe('UF 45,5');
  });
});

describe('measures', () => {
  it('formats areas', () => {
    expect(formatArea(95)).toBe('95 m\u00b2');
    expect(formatArea(1250)).toBe('1.250 m\u00b2');
  });

  it('formats a price per square metre', () => {
    expect(formatPerM2(26657.4)).toBe('$26.657/m\u00b2');
  });

  it('formats percentages with a real minus sign and a space before the symbol', () => {
    expect(formatPct(-5.2)).toBe('\u22125,2 %');
    expect(formatPct(5.2)).toBe('5,2 %');
    expect(formatPct(-12)).toBe('\u221212 %');
    expect(formatPct(-0.04)).toBe('0 %');
  });

  it('formats distances', () => {
    expect(formatDistance(1234)).toBe('1,2 km');
    expect(formatDistance(850)).toBe('850 m');
    expect(formatDistance(999.6)).toBe('1 km');
  });
});

describe('dates', () => {
  it('formats a date as day-month-year', () => {
    expect(formatDate('2026-12-04')).toBe('04-12-2026');
  });

  it('formats a short date with the Spanish month abbreviation', () => {
    expect(formatDateShort('2026-12-04')).toBe('04-dic');
    expect(formatDateShort('2026-09-30')).toBe('30-sep');
  });

  it('keeps the wall-clock date of a naive timestamp', () => {
    expect(formatDate('2026-12-04T23:59:39')).toBe('04-12-2026');
    expect(formatDate('2026-12-04 00:00:01.123456')).toBe('04-12-2026');
  });

  it('rejects anything that is not a date', () => {
    expect(() => formatDate('04-12-2026')).toThrow('Not a date');
    expect(() => formatDate('2026-13-04')).toThrow('Not a date');
  });
});
