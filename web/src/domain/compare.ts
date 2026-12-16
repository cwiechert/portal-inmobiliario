// The comparison of a few listings side by side (design 4.11): which ones, under which letter,
// what is best of each figure, and how the specifications of their pages go together.
import { locationKey } from './locations';
import type { Spec } from './specs';

/** The columns that fit on a screen and can still be told apart. */
export const MOST_COMPARED = 4;

/** The letter of the listing in that place of the comparison, from 0: `A` to `D`. */
export function letterAt(place: number): string {
  return String.fromCharCode('A'.charCodeAt(0) + place);
}

/** The letter of a listing, or null when it was not picked. */
export function letterOf(picked: readonly string[], id: string): string | null {
  const place = picked.indexOf(id);
  return place === -1 ? null : letterAt(place);
}

/** The ids of an address as a comparison: each once, and no more than fit. */
export function cleanPicks(ids: readonly string[]): string[] {
  return [...new Set(ids)].slice(0, MOST_COMPARED);
}

/** The picks with a listing added at the end, or without it; null when there is no room. */
export function togglePick(picked: readonly string[], id: string): string[] | null {
  if (picked.includes(id)) {
    return picked.filter((other) => other !== id);
  }
  return picked.length < MOST_COMPARED ? [...picked, id] : null;
}

/**
 * The places of the best value of a row: of the lowest or of the highest. None when fewer than
 * two listings have the figure, or when it is the same in all that have it.
 */
export function bestOf(
  values: readonly (number | null)[],
  best: 'lowest' | 'highest',
): ReadonlySet<number> {
  const known = values.filter((value) => value !== null);
  const lowest = Math.min(...known);
  const highest = Math.max(...known);
  if (known.length < 2 || lowest === highest) {
    return new Set();
  }
  const wanted = best === 'lowest' ? lowest : highest;
  return new Set(values.flatMap((value, place) => (value === wanted ? place : [])));
}

/** A specification with what each listing states of it; null for one that does not. */
export type SpecRow = { name: string; texts: (string | null)[] };

/**
 * The specifications of several pages, by name: those that tell the listings apart, and those
 * that are the same in all of them. A page states some forty, and most say "Sí" everywhere. The
 * order is the first page's, and after it what only the others state. `pages` has null for a
 * page that is not there, which says nothing about its listing: it makes no difference.
 * `told` are the names left out, which the comparison says in rows of its own.
 */
export function specRows(
  pages: readonly (readonly Spec[] | null)[],
  told: readonly string[],
): { differ: SpecRow[]; same: SpecRow[] } {
  const names = new Set(pages.flatMap((specs) => (specs ?? []).map(([name]) => name)));
  const rows = [...names]
    .filter((name) => !told.includes(name))
    .map((name) => ({
      name,
      texts: pages.map((specs) => specs?.find(([other]) => other === name)?.[1].trim() || null),
    }))
    .filter(({ texts }) => texts.some((text) => text !== null));
  const isSame = ({ texts }: SpecRow) => {
    const stated = texts.filter((_, place) => pages[place] !== null);
    return stated.length > 1 && new Set(stated).size === 1;
  };
  return { differ: rows.filter((row) => !isSame(row)), same: rows.filter(isSame) };
}

type Place = { lat: number; lon: number };

/**
 * The letters as the map draws them: one point per location, with the letters of all the
 * compared listings that share it. A place that is not known (undefined) keeps its letter.
 */
export function letterPoints(places: readonly (Place | undefined)[]) {
  const byKey = new Map<string, Place & { letters: string }>();
  places.forEach((place, index) => {
    if (place) {
      const key = locationKey(place.lat, place.lon);
      const letters = `${byKey.get(key)?.letters ?? ''}${letterAt(index)}`;
      byKey.set(key, { lat: place.lat, lon: place.lon, letters });
    }
  });
  return {
    type: 'FeatureCollection' as const,
    features: [...byKey.values()].map(({ lat, lon, letters }) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [lon, lat] as [number, number] },
      properties: { letters },
    })),
  };
}
export type LetterPoints = ReturnType<typeof letterPoints>;
