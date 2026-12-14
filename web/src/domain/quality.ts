// Listings whose figures cannot be right (140 bedrooms, 19.356 m², UF 18.850 a month). They are
// real rows of the portal, so they are kept, but they are left out of the results by default:
// one of them is enough to ruin a price scale or an average.
import type { ListingRow } from '@/data/schema';

export const QUALITY_FLAGS = [
  'bedrooms',
  'bathrooms',
  'area_large',
  'area_small',
  'price_high',
  'ppm2_low',
  'ppm2_high',
] as const;
export type QualityFlag = (typeof QUALITY_FLAGS)[number];

type Figures = Pick<
  ListingRow,
  'operation' | 'bedrooms' | 'bathrooms' | 'area_m2' | 'price_uf' | 'price_uf_per_m2'
>;

const isRent = (row: Figures) => row.operation === 'rent';

// Prices are judged in UF, which does not move with inflation. A missing value raises no flag.
// The limits of the prices are those of a rent. A sale has none yet: they are to be set on
// houses and apartments together, and the apartments for sale are not loaded
// (listing-kinds-design.md, step 11). Its rooms and its area are judged like those of a rent.
const CHECKS: Record<QualityFlag, (row: Figures) => boolean> = {
  bedrooms: (row) => row.bedrooms !== null && row.bedrooms > 10,
  bathrooms: (row) => row.bathrooms !== null && row.bathrooms > 10,
  area_large: (row) => row.area_m2 !== null && row.area_m2 > 2000,
  area_small: (row) => row.area_m2 !== null && row.area_m2 < 15,
  price_high: (row) => isRent(row) && row.price_uf !== null && row.price_uf > 1000,
  ppm2_low: (row) => isRent(row) && row.price_uf_per_m2 !== null && row.price_uf_per_m2 < 0.05,
  ppm2_high: (row) => isRent(row) && row.price_uf_per_m2 !== null && row.price_uf_per_m2 > 3,
};

/** Why a listing counts as an outlier; empty for a normal one. */
export function qualityFlags(row: Figures): QualityFlag[] {
  return QUALITY_FLAGS.filter((flag) => CHECKS[flag](row));
}

export function isOutlier(row: Figures): boolean {
  return QUALITY_FLAGS.some((flag) => CHECKS[flag](row));
}
