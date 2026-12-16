import { describe, expect, it } from 'vitest';
import type { PriceVersion } from '@/data/schema';
import { hasCut, priceCutOf, priceSteps, stepLine } from './priceHistory';

/** UF at $40.000. */
function version(day: string, price: number, currency: 'CLP' | 'CLF' = 'CLP'): PriceVersion {
  const price_clp = currency === 'CLF' ? price * 40_000 : price;
  return {
    version: `${day}T08:00:00.123456`,
    price,
    currency,
    price_clp,
    price_uf: price_clp / 40_000,
  };
}

describe('priceCutOf', () => {
  const row = (drop_from_peak_pct: number | null, is_project = false) => ({
    drop_from_peak_pct,
    is_project,
  });

  it('is how far the price is below the highest one, from 1%', () => {
    expect(priceCutOf(row(-5.3))).toBe(5.3);
    expect(priceCutOf(row(-1))).toBe(1);
    expect(priceCutOf(row(-0.9))).toBeNull();
    expect(priceCutOf(row(0))).toBeNull();
    expect(priceCutOf(row(null))).toBeNull();
  });

  it('is nothing for a project', () => {
    expect(priceCutOf(row(-12, true))).toBeNull();
  });

  it('counts for each choice of the filter it reaches', () => {
    expect([1, 5, 10].map((cut) => hasCut(row(-5), cut as 1 | 5 | 10))).toEqual([
      true,
      true,
      false,
    ]);
    expect(hasCut(row(-4.9), 5)).toBe(false);
    expect(hasCut(row(-0.5), 1)).toBe(false);
  });
});

describe('priceSteps', () => {
  it('has a step for each change of the price, oldest first, whatever else changed', () => {
    const steps = priceSteps(
      [
        version('2026-12-10', 900_000),
        version('2026-12-04', 1_000_000),
        version('2026-12-05', 1_000_000),
        version('2026-12-12', 900_000),
      ],
      'rent',
    );
    expect(steps.map(({ at, price }) => [at.slice(0, 10), price])).toEqual([
      ['2026-12-04', 1_000_000],
      ['2026-12-10', 900_000],
    ]);
    expect(steps[0]?.change).toBeNull();
    expect(steps[1]?.change).toBeCloseTo(-10);
  });

  it('measures a change of currency in the same money', () => {
    const steps = priceSteps(
      [version('2026-12-04', 2_000_000), version('2026-12-10', 49, 'CLF')],
      'rent',
    );
    expect(steps[1]).toMatchObject({ price: 49, currency: 'CLF', amount: 1_960_000 });
    expect(steps[1]?.change).toBeCloseTo(-2);
  });

  it('is in UF for a sale', () => {
    const steps = priceSteps(
      [version('2026-12-04', 8000, 'CLF'), version('2026-12-10', 300_000_000)],
      'sale',
    );
    expect(steps.map(({ amount }) => amount)).toEqual([8000, 7500]);
  });

  it('leaves out a version without a price, and says nothing of a change without a rate', () => {
    const steps = priceSteps(
      [
        version('2026-12-04', 50, 'CLF'),
        {
          ...version('2026-12-05', 0),
          price: null,
          currency: null,
          price_clp: null,
          price_uf: null,
        },
        { ...version('2026-12-06', 1500), currency: 'USD', price_clp: null, price_uf: null },
      ],
      'rent',
    );
    expect(steps).toHaveLength(2);
    expect(steps[1]).toMatchObject({ currency: 'USD', amount: null, change: null });
  });
});

describe('stepLine', () => {
  const steps = (...versions: PriceVersion[]) => priceSteps(versions, 'rent');

  it('holds each price until the next one, and the last until the end', () => {
    const line = stepLine(
      steps(version('2026-12-04', 1_000_000), version('2026-12-09', 900_000)),
      '2026-12-14T08:00:00.5',
    );
    // Halfway through the ten days, and down by half of the 20% the box holds.
    expect(line).toBe('M0 0 H50 V50 H100');
  });

  it('takes the height it needs for a larger change', () => {
    const line = stepLine(
      steps(version('2026-12-04', 500_000), version('2026-12-09', 1_000_000)),
      '2026-12-14T08:00:00',
    );
    expect(line).toBe('M0 100 H50 V0 H100');
  });

  it('is nothing without a change, or without time between the ends', () => {
    expect(stepLine(steps(version('2026-12-04', 1)), '2026-12-14T08:00:00')).toBeNull();
    expect(
      stepLine(steps(version('2026-12-04', 2), version('2026-12-05', 1)), '2026-12-04T08:00:00'),
    ).toBeNull();
    expect(stepLine([], '2026-12-14T08:00:00')).toBeNull();
  });
});
