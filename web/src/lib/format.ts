// Numbers, prices and dates in Chilean format (es-CL).
// Intl only draws the digits (thousands dot, decimal comma, rounding). Prefixes, units,
// the minus sign and month names are added by hand, so Node and every browser agree.

const LOCALE = 'es-CL';
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function decimalFormat(minimumFractionDigits: number, maximumFractionDigits: number) {
  return new Intl.NumberFormat(LOCALE, {
    useGrouping: 'always',
    signDisplay: 'negative', // never "-0"
    minimumFractionDigits,
    maximumFractionDigits,
  });
}

const integer = decimalFormat(0, 0);
const upToOneDecimal = decimalFormat(0, 1);
const twoDecimals = decimalFormat(2, 2);

/** Formats the digits and swaps Intl's ASCII hyphen for a real minus sign (U+2212). */
function digits(format: Intl.NumberFormat, value: number): string {
  return format.format(value).replace('-', '−');
}

export function formatClp(value: number): string {
  return `$${digits(integer, value)}`;
}

export function formatUf(value: number, mode: 'full' | 'compact'): string {
  return `UF ${digits(mode === 'full' ? twoDecimals : upToOneDecimal, value)}`;
}

export function formatUsd(value: number): string {
  return `US$${digits(integer, value)}`;
}

/** A price in the currency it was published in: `$1.866.000`, `UF 45,00`, `US$3.000`. */
export function formatPrice(value: number, currency: 'CLP' | 'CLF' | 'USD'): string {
  if (currency === 'CLF') return formatUf(value, 'full');
  if (currency === 'USD') return formatUsd(value);
  return formatClp(value);
}

/** The peso value of one UF or one dollar, with cents: `$41.467,45`. */
export function formatRate(value: number): string {
  return `$${digits(twoDecimals, value)}`;
}

export function formatInteger(value: number): string {
  return digits(integer, value);
}

export function formatCompactPrice(value: number, currency: 'clp' | 'uf'): string {
  if (currency === 'uf') return formatUf(value, 'compact');
  if (Math.round(value) < 1_000_000) return formatClp(value);
  return `$${digits(upToOneDecimal, value / 1_000_000)}M`;
}

export function formatArea(squareMeters: number): string {
  return `${digits(integer, squareMeters)} m²`;
}

/** A monthly price per square metre, in pesos: `$26.657/m²`. */
export function formatPerM2(pesos: number): string {
  return `${formatClp(pesos)}/m²`;
}

export function formatPct(percent: number): string {
  return `${digits(upToOneDecimal, percent)} %`;
}

export function formatDistance(meters: number): string {
  if (Math.round(meters) < 1000) return `${digits(integer, meters)} m`;
  return `${digits(upToOneDecimal, meters / 1000)} km`;
}

/** Reads the calendar date at the start of `2026-12-04` or `2026-12-04T01:59:39`. */
function dateParts(value: string): { year: string; month: string; day: string; monthName: string } {
  const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})/.exec(value) ?? [];
  const monthName = MONTHS[Number(month) - 1];
  if (!year || !month || !day || !monthName) throw new Error(`Not a date: ${value}`);
  return { year, month, day, monthName };
}

export function formatDate(value: string): string {
  const { year, month, day } = dateParts(value);
  return `${day}-${month}-${year}`;
}

export function formatDateShort(value: string): string {
  const { day, monthName } = dateParts(value);
  return `${day}-${monthName}`;
}
