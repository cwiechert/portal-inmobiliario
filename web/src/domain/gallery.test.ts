import { describe, expect, it } from 'vitest';
import { galleryIds } from './gallery';

const COVER = '776757-MLC81360217425_122024';
const A = '601234-MLC70000000001_062023';
const B = '601235-MLC70000000002_062023';
const C = '601236-MLC70000000003_062023';

describe('galleryIds', () => {
  it('is empty for a listing without a cover whose page gave no picture', () => {
    expect(galleryIds(null, [])).toEqual([]);
  });

  it('is the cover alone while there is no page: not read, or not here yet', () => {
    expect(galleryIds(COVER, [])).toEqual([COVER]);
  });

  it("is the page's pictures in their order when the card has no cover", () => {
    expect(galleryIds(null, [B, A, C])).toEqual([B, A, C]);
  });

  it("shows the cover once when it is the page's first picture, as a page has it", () => {
    expect(galleryIds(COVER, [COVER, A, B])).toEqual([COVER, A, B]);
  });

  it('moves the cover to the front when the page has it further down', () => {
    expect(galleryIds(COVER, [A, COVER, B])).toEqual([COVER, A, B]);
    expect(galleryIds(COVER, [A, B, COVER])).toEqual([COVER, A, B]);
  });

  it("puts a cover that changed since the page was read before all of the page's pictures", () => {
    expect(galleryIds(COVER, [A, B, C])).toEqual([COVER, A, B, C]);
  });

  it('shows a picture the page names twice once, where it comes first', () => {
    expect(galleryIds(COVER, [A, B, A, C, B])).toEqual([COVER, A, B, C]);
    expect(galleryIds(null, [A, A])).toEqual([A]);
    expect(galleryIds(COVER, [COVER, A, COVER])).toEqual([COVER, A]);
  });

  it('leaves the list it was given as it was', () => {
    const page = [A, COVER, A];
    galleryIds(COVER, page);
    expect(page).toEqual([A, COVER, A]);
  });
});
