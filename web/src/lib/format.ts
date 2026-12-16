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
const oneDecimal = decimalFormat(1, 1);
const twoDecimals = decimalFormat(2, 2);
const UF_DIGITS = [integer, oneDecimal, twoDecimals] as const;

/** Formats the digits and swaps Intl's ASCII hyphen for a real minus sign (U+2212). */
function digits(format: Intl.NumberFormat, value: number): string {
  return format.format(value).replace('-', '−');
}

export function formatClp(value: number): string {
  return `$${digits(integer, value)}`;
}

/** UF with that many decimals: the rent of a home has two (`UF 45,00`), its price none. */
export function formatUf(value: number, decimals: 0 | 1 | 2): string {
  return `UF ${digits(UF_DIGITS[decimals], value)}`;
}

export function formatUsd(value: number): string {
  return `US$${digits(integer, value)}`;
}

/** A price in the currency it was published in: `$1.866.000`, `UF 45,00`, `US$3.000`. */
export function formatPrice(value: number, currency: 'CLP' | 'CLF' | 'USD'): string {
  if (currency === 'CLF') return formatUf(value, 2);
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

/** Pesos where there is little room, in millions: `$1,9M`; under a million whole. */
export function formatCompactClp(value: number): string {
  if (Math.round(value) < 1_000_000) return formatClp(value);
  return `$${digits(upToOneDecimal, value / 1_000_000)}M`;
}

export function formatArea(squareMeters: number): string {
  return `${digits(integer, squareMeters)} m²`;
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

/** `08:12`, of a timestamp that is in Chile time already. */
export function formatTime(value: string): string {
  const [, time] = /^\d{4}-\d{2}-\d{2}[T ](\d{2}:\d{2})/.exec(value) ?? [];
  if (!time) throw new Error(`Not a timestamp: ${value}`);
  return time;
}

export function formatDateShort(value: string): string {
  const { day, monthName } = dateParts(value);
  return `${day}-${monthName}`;
}
