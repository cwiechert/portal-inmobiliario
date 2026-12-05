/** Lower case and without accents, so "Ñuñoa", "ñuñoa" and "nunoa" all compare equal. */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
