/**
 * The pictures of an open listing in the order its gallery shows them: the cover of its card
 * first, then the pictures of its own page without that one. The cover leads because it is the
 * picture the list showed, and because the card is read every day and the page once: a cover
 * that changed since is not among the page's pictures, and one that the page has further down
 * is not shown twice. Nor is a picture the page names twice.
 */
export function galleryIds(coverId: string | null, pictureIds: readonly string[]): string[] {
  return [...new Set(coverId === null ? pictureIds : [coverId, ...pictureIds])];
}
