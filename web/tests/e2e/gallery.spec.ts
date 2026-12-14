// The gallery of an open listing and the specifications of its page (milestone 13.1; design
// docs/listing-kinds-design.md, section 5.3). In mock mode a picture is a drawing held in its
// own address, with its id in it: no spec asks a server for a picture, and which pictures the
// gallery holds is read from their addresses.
import {
  collectErrors,
  expect,
  type Locator,
  openApp,
  type Page,
  returnToTab,
  sidePanel,
  type TestWindow,
  test,
} from './helpers.ts';

// MOCK000061 has nine pictures, the fourth and the eighth upright, and is the 274th of the
// results (page 3). MOCK000002 has three and MOCK000051 thirty. MOCK000015 has no cover, and
// the page of MOCK000071, which the portal dropped, was never read.
const NINE = '/?id=MOCK000061';
const PAGE_OF_NINE = '/?p=3';
const THREE = '/?id=MOCK000002';
const THIRTY = '/?id=MOCK000051';
const PAGE_OF_NO_COVER = '/?p=7';
const NEVER_READ = '/?id=MOCK000071';

const details = (page: Page) => sidePanel(page).getByRole('region', { name: 'Listing details' });
const strip = (page: Page) => details(page).getByRole('group', { name: 'Pictures' });
/** `3 / 9`: the place of the picture in sight. */
const counter = (page: Page) => details(page).getByText(/^\d+ \/ \d+$/);
const previous = (page: Page) => details(page).getByRole('button', { name: 'Previous picture' });
const next = (page: Page) => details(page).getByRole('button', { name: 'Next picture' });
/** Every picture of the gallery that is in the document, in sight or not. */
const pictures = (page: Page) => strip(page).locator('img');
const title = (page: Page) => details(page).getByRole('heading', { level: 2 });

/** Where the strip is, counted in pictures from 0: a whole number once it rests on one. */
const restsOn = (page: Page) => strip(page).evaluate((box) => box.scrollLeft / box.clientWidth);

/** The place of a mock picture in its gallery, from 1: the two digits after `MLC` in its id. */
const PLACE = String.raw`<title>\d+-MLC(\d\d)\d+_\d+</title>`;

/** The places of the pictures the document holds. */
function places(page: Page) {
  return pictures(page).evaluateAll(
    (imgs, pattern) =>
      imgs.map((img) => {
        const found = new RegExp(pattern).exec(decodeURIComponent((img as HTMLImageElement).src));
        return found ? Number(found[1]) + 1 : null;
      }),
    PLACE,
  );
}

type Watched = { asked: number[]; most: number };

/** From here on: every picture the gallery asks for, and the most it holds at a time. */
async function watchPictures(page: Page) {
  await strip(page).evaluate((box, pattern) => {
    const seen = { asked: new Set<number>(), most: 0 };
    (window as unknown as { watched: () => Watched }).watched = () => ({
      asked: [...seen.asked].sort((a, b) => a - b),
      most: seen.most,
    });
    const look = () => {
      const imgs = [...box.querySelectorAll('img')];
      seen.most = Math.max(seen.most, imgs.length);
      for (const img of imgs) {
        const found = new RegExp(pattern).exec(decodeURIComponent(img.src));
        seen.asked.add(found ? Number(found[1]) + 1 : 0);
      }
    };
    look();
    new MutationObserver(look).observe(box, { childList: true, subtree: true });
  }, PLACE);
}

const watched = (page: Page) =>
  page.evaluate(() => (window as unknown as { watched: () => Watched }).watched());

/** How far under the strip the listing's title starts. */
async function roomUnderStrip(page: Page) {
  const [pictureBox, titleBox] = [await strip(page).boundingBox(), await title(page).boundingBox()];
  return (titleBox?.y ?? 0) - ((pictureBox?.y ?? 0) + (pictureBox?.height ?? 0));
}

test('a listing opens with its cover, and its other pictures come with nothing under them moving', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page, PAGE_OF_NINE);
  // What the gallery holds each time the page changes, and where the title under it is.
  await page.evaluate(() => {
    type Seen = { pictures: number; buttons: number; top: number };
    const seen: Seen[] = [];
    (window as unknown as { seen: Seen[] }).seen = seen;
    new MutationObserver(() => {
      const box = document.querySelector('[aria-label="Pictures"]');
      const heading = document.querySelector('[aria-label="Listing details"] h2');
      if (box && heading) {
        seen.push({
          pictures: box.querySelectorAll('img').length,
          buttons: document.querySelectorAll('button[aria-label$=" picture"]').length,
          top: heading.getBoundingClientRect().top,
        });
      }
    }).observe(document.body, { childList: true, subtree: true });
  });

  await sidePanel(page).locator('[data-row="MOCK000061"]').click();
  await expect(counter(page)).toHaveText('1 / 9');
  await expect(pictures(page)).toHaveCount(2);
  const seen = await page.evaluate(
    () =>
      (window as unknown as { seen: { pictures: number; buttons: number; top: number }[] }).seen,
  );
  // Before its page answered: the cover alone, with no buttons. Then the picture after it too.
  expect(seen[0]).toMatchObject({ pictures: 1, buttons: 0 });
  expect(seen.at(-1)).toMatchObject({ pictures: 2, buttons: 2 });
  // The room of the buttons was there from the start: 8 px, their 28, and the 16 between two
  // parts of the panel.
  expect(new Set(seen.map(({ top }) => top)).size).toBe(1);
  expect(await roomUnderStrip(page)).toBe(52);

  // The cover is the picture the row showed, and the others follow in the page's order.
  await expect(details(page).getByRole('img', { name: /^Cover picture of/ })).toBeVisible();
  expect(await places(page)).toEqual([1, 2]);
  // Opening a listing places the focus on its panel, as before: the gallery never takes it.
  await expect(details(page)).toBeFocused();

  // Another listing starts at its own cover, and so does this one when it is opened again:
  // from the third picture of the other, and with its own pictures here already.
  await next(page).click();
  await next(page).click();
  await expect(counter(page)).toHaveText('3 / 9');
  await expect.poll(() => restsOn(page)).toBe(2);
  await details(page).getByRole('button', { name: 'Next listing' }).click();
  await expect(details(page)).toContainText('275 of 1.177');
  await expect(counter(page)).toHaveText(/^1 \/ \d+$/);
  expect(await restsOn(page)).toBe(0);
  await next(page).click();
  await next(page).click();
  await expect(counter(page)).toHaveText(/^3 \/ \d+$/);
  await expect.poll(() => restsOn(page)).toBe(2);
  await details(page).getByRole('button', { name: 'Previous listing' }).click();
  await expect(details(page)).toContainText('274 of 1.177');
  await expect(counter(page)).toHaveText('1 / 9');
  expect(await restsOn(page)).toBe(0);
  expect(errors).toEqual([]);
});

test('with the focus on the pictures the arrow keys, Home and End move them, and go no further', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page, NINE);
  await expect(counter(page)).toHaveText('1 / 9');
  /** The box of the panel that scrolls up and down, which Home and End would move. */
  const scroller = strip(page).locator('xpath=ancestor::*[contains(@class, "overflow-y-auto")][1]');

  // The strip is the stop of the Tab key after the two buttons of the marks.
  await details(page).getByRole('button', { name: 'Discard' }).focus();
  await page.keyboard.press('Tab');
  await expect(strip(page)).toBeFocused();
  // By a `tabindex` of its own: this browser stops at any box that scrolls, others do not.
  await expect(strip(page)).toHaveAttribute('tabindex', '0');
  // What reaches the document from here on.
  await page.evaluate(() => {
    const heard: string[] = [];
    (window as unknown as { heard: string[] }).heard = heard;
    document.addEventListener('keydown', (event) => heard.push(event.key));
  });

  await page.keyboard.press('ArrowRight');
  await expect(counter(page)).toHaveText('2 / 9');
  await expect.poll(() => restsOn(page)).toBe(1);
  expect(await places(page)).toEqual([1, 2, 3]);
  // Two presses before the strip is there add up.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(counter(page)).toHaveText('4 / 9');
  await expect.poll(() => restsOn(page)).toBe(3);
  await page.keyboard.press('ArrowLeft');
  await expect(counter(page)).toHaveText('3 / 9');
  await expect.poll(() => restsOn(page)).toBe(2);

  // To the last picture. The panel, which End would scroll to its foot, stays at its top.
  await page.keyboard.press('End');
  await expect(counter(page)).toHaveText('9 / 9');
  await expect.poll(() => restsOn(page)).toBe(8);
  expect(await places(page)).toEqual([8, 9]);
  expect(await scroller.evaluate((box) => box.scrollTop)).toBe(0);
  expect(await scroller.evaluate((box) => box.scrollHeight - box.clientHeight)).toBeGreaterThan(0);
  // There is nothing after the last: Right does nothing, and Left is one step from there.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await expect(counter(page)).toHaveText('8 / 9');
  await expect.poll(() => restsOn(page)).toBe(7);

  // And to the first, with nothing before it.
  await page.keyboard.press('Home');
  await expect(counter(page)).toHaveText('1 / 9');
  await expect.poll(() => restsOn(page)).toBe(0);
  expect(await scroller.evaluate((box) => box.scrollTop)).toBe(0);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  await expect(counter(page)).toHaveText('2 / 9');
  await expect.poll(() => restsOn(page)).toBe(1);

  // None of those keys went past the gallery.
  const heard = () => page.evaluate(() => (window as unknown as { heard: string[] }).heard);
  expect(await heard()).toEqual([]);
  // A key pressed with another one held is not the gallery's (Alt and Left is the browser's
  // way back): it goes on, and the pictures stay. The next Right is one step from where they
  // were.
  await page.keyboard.press('Shift+ArrowRight');
  expect(await heard()).toEqual(['Shift', 'ArrowRight']);
  await page.keyboard.press('ArrowRight');
  await expect(counter(page)).toHaveText('3 / 9');
  await expect.poll(() => restsOn(page)).toBe(2);
  // Nor is Esc: it closes the panel.
  await page.keyboard.press('Escape');
  await expect(details(page)).toHaveCount(0);
  expect(await heard()).toEqual(['Shift', 'ArrowRight', 'Escape']);
  expect(errors).toEqual([]);
});

test('a move is smooth, and made at once for whoever asked for less motion', async ({ page }) => {
  await openApp(page, NINE);
  await expect(counter(page)).toHaveText('1 / 9');
  // How far the strip is, in pictures, in the very task that pressed Right: read by the page
  // itself, since from here the answer would come after the move.
  const movedAtOnce = () =>
    strip(page).evaluate((box) => {
      const from = box.scrollLeft;
      box.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
      );
      return (box.scrollLeft - from) / box.clientWidth;
    });

  // It has only set out.
  expect(await movedAtOnce()).toBe(0);
  await expect(counter(page)).toHaveText('2 / 9');
  await expect.poll(() => restsOn(page)).toBe(1);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await movedAtOnce()).toBe(1);
  await expect(counter(page)).toHaveText('3 / 9');
  expect(await restsOn(page)).toBe(2);
});

test('a move that ends short of where it was sent leaves the count on the picture the strip rests on', async ({
  page,
}) => {
  await openApp(page, NINE);
  await expect(counter(page)).toHaveText('1 / 9');
  await next(page).click();
  await next(page).click();
  await expect(counter(page)).toHaveText('3 / 9');
  await expect.poll(() => restsOn(page)).toBe(2);

  // Left sets the strip on its way to the picture before, and the count says so at once. A
  // finger can take the strip from such a move and leave it on another picture: not in this
  // browser, which ends the move where it was sent whatever a finger or a wheel does
  // meanwhile. So the page itself does it here, in the task that pressed the key.
  const cutShortAt = (place: number) =>
    strip(page).evaluate((box, to) => {
      box.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }),
      );
      box.scrollTo({ left: (to - 1) * box.clientWidth, behavior: 'instant' });
    }, place);

  await cutShortAt(5);
  await expect(counter(page)).toHaveText('5 / 9');
  expect(await restsOn(page)).toBe(4);
  expect(await places(page)).toEqual([4, 5, 6]);
  // The buttons and the keys go on from where the strip is.
  await previous(page).click();
  await expect(counter(page)).toHaveText('4 / 9');
  await expect.poll(() => restsOn(page)).toBe(3);
});

test('a finger that takes the strip from a button leads the count, also without `scrollend`', async ({
  page,
}) => {
  // A browser that has no such event (Safari had none for years): the page never hears it.
  await page.addInitScript(() => {
    window.addEventListener('scrollend', (event) => event.stopImmediatePropagation(), true);
  });
  await openApp(page, NINE);
  await expect(counter(page)).toHaveText('1 / 9');
  for (const place of ['2 / 9', '3 / 9', '4 / 9']) {
    await next(page).click();
    await expect(counter(page)).toHaveText(place);
  }
  await expect.poll(() => restsOn(page)).toBe(3);

  // Next sets out for the fifth; a finger stops it on the way and goes back to the second. The
  // page does it all in one task, as in the test above.
  await strip(page).evaluate((box) => {
    const button = document.querySelector('button[aria-label="Next picture"]');
    (button as HTMLButtonElement).click();
    box.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
    box.scrollTo({ left: box.clientWidth, behavior: 'instant' });
  });
  await expect(counter(page)).toHaveText('2 / 9');
  expect(await places(page)).toEqual([1, 2, 3]);
});

test('the picture in sight stays when the strip gets another width', async ({ page }) => {
  await openApp(page, THIRTY);
  await expect(counter(page)).toHaveText('1 / 30');
  await strip(page).focus();
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowLeft');
  await expect(counter(page)).toHaveText('29 / 30');
  await expect.poll(() => restsOn(page)).toBe(28);
  const widthOf = () => strip(page).evaluate((box) => box.clientWidth);

  // A window that becomes a phone's, a wider one, and a phone on its side. The far pictures
  // are the ones that moved, since the place of the strip is counted in pixels.
  for (const [width, height] of [
    [390, 844],
    [700, 844],
    [844, 390],
  ] as const) {
    const before = await widthOf();
    await page.setViewportSize({ width, height });
    await expect.poll(widthOf).not.toBe(before);
    await expect.poll(() => restsOn(page)).toBe(28);
    // Two frames for the scroll to be reported, if there was one.
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    await expect(counter(page)).toHaveText('29 / 30');
    expect(await places(page)).toEqual([28, 29, 30]);
  }
});

test('the two buttons move the pictures; at an end a button keeps the focus and does nothing', async ({
  page,
}) => {
  await openApp(page, THREE);
  await expect(counter(page)).toHaveText('1 / 3');
  // The count is said when it changes.
  await expect(counter(page)).toHaveAttribute('aria-live', 'polite');
  // At the first picture there is no way back. The button is still a button that can have
  // the focus: `aria-disabled`, never `disabled`.
  await expect(previous(page)).toBeDisabled();
  await expect(previous(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(previous(page)).not.toHaveAttribute('disabled');
  await expect(next(page)).toBeEnabled();

  await next(page).click();
  await expect(counter(page)).toHaveText('2 / 3');
  await expect.poll(() => restsOn(page)).toBe(1);
  await expect(previous(page)).toBeEnabled();
  await expect(next(page)).toBeFocused();

  // With the keyboard up to the last one: the button can no longer be used, and has the focus.
  await page.keyboard.press('Enter');
  await expect(counter(page)).toHaveText('3 / 3');
  await expect.poll(() => restsOn(page)).toBe(2);
  await expect(next(page)).toBeDisabled();
  await expect(next(page)).not.toHaveAttribute('disabled');
  await expect(next(page)).toBeFocused();
  // Pressed there again it does nothing, and neither does a click of the mouse on it: the
  // next press of the other button is one step back from the last picture.
  await page.keyboard.press('Enter');
  const box = await next(page).boundingBox();
  const [x, y] = [(box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + 10];
  // Nor does a double one mark any text, as it would on the line the button is in.
  await page.mouse.dblclick(x, y);
  expect(await page.evaluate(() => getSelection()?.toString())).toBe('');
  await previous(page).click();
  await expect(counter(page)).toHaveText('2 / 3');
  await expect.poll(() => restsOn(page)).toBe(1);
  await previous(page).click();
  await expect(counter(page)).toHaveText('1 / 3');
  await expect(previous(page)).toBeDisabled();
  await expect(previous(page)).toBeFocused();
});

test('the gallery holds the picture in sight and its two neighbours, and asks for none on the way', async ({
  page,
}) => {
  await openApp(page, THIRTY);
  await expect(counter(page)).toHaveText('1 / 30');
  // Every picture has its place from the start, 4:3 whatever is in it.
  const slides = await strip(page)
    .locator(':scope > div')
    .evaluateAll((boxes) =>
      boxes.map((box) => {
        const { width, height } = box.getBoundingClientRect();
        return `${width}x${height}`;
      }),
    );
  expect(slides).toHaveLength(30);
  expect(new Set(slides)).toEqual(new Set(['370x277.5']));
  // A scrollbar that comes with the specifications takes no width from the pictures. Its room
  // is there before: this browser hides it, so only the style can be read.
  const panelBox = strip(page).locator('xpath=ancestor::*[contains(@class, "overflow-y-auto")][1]');
  await expect(panelBox).toHaveCSS('scrollbar-gutter', 'stable');
  // What the strip is for a real finger and a real screen, which this browser cannot show: a
  // strip that was thrown stops at the very next picture, a swipe at an end goes no further
  // than the strip, and no scrollbar takes its height from the pictures (they are all hidden
  // here).
  const made = await strip(page).evaluate((box) => {
    const [own, slide] = [getComputedStyle(box), getComputedStyle(box.children[1] as Element)];
    return {
      stopsAt: `${own.scrollSnapType}, ${slide.scrollSnapAlign}, ${slide.scrollSnapStop}`,
      pastAnEnd: own.overscrollBehaviorX,
      scrollbar: own.scrollbarWidth,
    };
  });
  expect(made).toEqual({
    stopsAt: 'x mandatory, start, always',
    pastAnEnd: 'contain',
    scrollbar: 'none',
  });

  await watchPictures(page);
  expect(await places(page)).toEqual([1, 2]);
  await strip(page).focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => restsOn(page)).toBe(1);
  expect(await places(page)).toEqual([1, 2, 3]);

  // To the last: the strip passes 26 pictures, and none of them is asked for.
  await page.keyboard.press('End');
  await expect(counter(page)).toHaveText('30 / 30');
  await expect.poll(() => restsOn(page)).toBe(29);
  expect(await places(page)).toEqual([29, 30]);
  await previous(page).click();
  await expect(counter(page)).toHaveText('29 / 30');
  await expect.poll(() => restsOn(page)).toBe(28);
  expect(await places(page)).toEqual([28, 29, 30]);
  expect(await watched(page)).toEqual({ asked: [1, 2, 3, 28, 29, 30], most: 3 });
});

test('a picture is asked for large and without a referrer, and is drawn whole on its grey box', async ({
  page,
}) => {
  await openApp(page, NINE);
  await expect(counter(page)).toHaveText('1 / 9');
  // 1000 px wide, where the cover of a row is 320.
  const cover = details(page).getByRole('img', { name: /^Cover picture of/ });
  await expect
    .poll(() => cover.evaluate((img) => (img as HTMLImageElement).naturalWidth))
    .toBe(1000);

  // The fourth picture is upright: it shows whole, with the grey of its box beside it.
  await next(page).click();
  await next(page).click();
  await next(page).click();
  await expect(counter(page)).toHaveText('4 / 9');
  await expect.poll(() => restsOn(page)).toBe(3);
  const upright = details(page).getByRole('img', {
    name: 'Picture 4: 1 bedroom apartment in Las Condes',
  });
  await expect.poll(() => upright.evaluate((img) => (img as HTMLImageElement).complete)).toBe(true);
  const drawn = await upright.evaluate((element) => {
    const img = element as HTMLImageElement;
    const slide = img.parentElement as HTMLElement;
    const [inner, outer] = [img.getBoundingClientRect(), slide.getBoundingClientRect()];
    return {
      natural: `${img.naturalWidth}x${img.naturalHeight}`,
      fit: getComputedStyle(img).objectFit,
      fills: inner.width === outer.width && inner.height === outer.height,
      slide: `${outer.width}x${outer.height}`,
      ground: getComputedStyle(slide).backgroundColor,
    };
  });
  expect(drawn).toEqual({
    natural: '750x1000',
    fit: 'contain',
    fills: true,
    slide: '370x277.5',
    ground: 'rgb(223, 226, 231)',
  });

  // Three pictures are in the document, each asked for without a referrer, and a screen
  // reader gets the one in sight.
  await expect(pictures(page)).toHaveCount(3);
  for (const img of await pictures(page).all()) {
    await expect(img).toHaveAttribute('referrerpolicy', 'no-referrer');
  }
  await expect(strip(page).getByRole('img')).toHaveCount(1);
});

test('a picture that cannot be loaded says so in its box, which keeps its size', async ({
  page,
}) => {
  await openApp(page, NINE);
  await expect(counter(page)).toHaveText('1 / 9');
  /** The place of the first picture, and the strip around it. */
  const first = strip(page).locator(':scope > div').first();
  const sizes = async () => [await first.boundingBox(), await strip(page).boundingBox()];
  const before = await sizes();
  expect(before[0]).toMatchObject({ width: 370, height: 277.5 });

  // A mock picture always loads: the browser's report of one that did not is made here.
  await pictures(page)
    .first()
    .evaluate((img) => img.dispatchEvent(new Event('error')));
  await expect(first.getByText('Picture not available')).toBeVisible();
  await expect(pictures(page)).toHaveCount(1);
  expect(await sizes()).toEqual(before);
  await expect(counter(page)).toHaveText('1 / 9');

  // The others are as they were, and the one that failed still says so on the way back.
  await next(page).click();
  await expect(counter(page)).toHaveText('2 / 9');
  await expect.poll(() => restsOn(page)).toBe(1);
  await expect(strip(page).getByRole('img', { name: /^Picture 2: / })).toBeVisible();
  await previous(page).click();
  await expect.poll(() => restsOn(page)).toBe(0);
  await expect(strip(page).getByText('Picture not available')).toBeVisible();
});

test('a listing whose page was never read shows its cover alone, with no buttons and no count', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page, NEVER_READ);
  await expect(details(page)).toContainText('MOCK000071');

  await expect(details(page).getByRole('img', { name: /^Cover picture of/ })).toBeVisible();
  await expect(pictures(page)).toHaveCount(1);
  await expect(details(page).getByRole('button', { name: /picture$/ })).toHaveCount(0);
  await expect(counter(page)).toHaveCount(0);
  // Nothing to move, so the keyboard does not stop on the picture; and no room is kept for
  // buttons that will not come: the title follows the picture.
  await expect(strip(page)).not.toHaveAttribute('tabindex');
  expect(await roomUnderStrip(page)).toBe(16);
  // What a page states is not there either: the facts are the only list.
  await expect(details(page).getByRole('heading', { name: 'Specifications' })).toHaveCount(0);
  await expect(details(page).locator('dl')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('a listing whose page cannot be read says so next to a Retry, which brings the rest', async ({
  page,
}) => {
  await openApp(page, PAGE_OF_NINE);
  const failNextPage = () =>
    page.evaluate(() => (window as unknown as TestWindow).__test.failNextPage());
  await failNextPage();
  await sidePanel(page).locator('[data-row="MOCK000061"]').click();

  const said = details(page).getByRole('alert');
  const retry = details(page).getByRole('button', { name: 'Retry' });
  await expect(said).toHaveText('The rest of this listing could not be loaded.');
  // The cover is there as before, and the line is in the room of the buttons.
  await expect(pictures(page)).toHaveCount(1);
  await expect(counter(page)).toHaveCount(0);
  expect(await roomUnderStrip(page)).toBe(52);

  // It fails once more: the button keeps the focus, and the line its place, all along.
  await failNextPage();
  await retry.focus();
  await page.keyboard.press('Enter');
  await expect(retry).toHaveAttribute('aria-disabled', 'true');
  await expect(said).toBeVisible();
  await expect(retry).toHaveAttribute('aria-disabled', 'false');
  await expect(retry).toBeFocused();

  // It answers: the pictures take the place of the line, and the focus goes on from them.
  await page.keyboard.press('Enter');
  await expect(counter(page)).toHaveText('1 / 9');
  await expect(said).toHaveCount(0);
  await expect(strip(page)).toBeFocused();
  await expect(details(page).getByRole('heading', { name: 'Specifications' })).toBeVisible();
  expect(await roomUnderStrip(page)).toBe(52);
});

test('a listing whose page could not be read says nothing when it is opened again, until it fails again', async ({
  page,
}) => {
  await openApp(page, PAGE_OF_NINE);
  const failNextPage = () =>
    page.evaluate(() => (window as unknown as TestWindow).__test.failNextPage());
  const row = sidePanel(page).locator('[data-row="MOCK000061"]');
  const said = details(page).getByRole('alert');

  await failNextPage();
  await row.click();
  await expect(said).toBeVisible();
  await sidePanel(page).getByRole('button', { name: 'Close', exact: true }).click();
  await expect(details(page)).toHaveCount(0);

  // What the panel says each time the page changes, from its opening on.
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    new MutationObserver(() => {
      const region = document.querySelector('[aria-label="Listing details"]');
      if (region) {
        seen.push(region.querySelector('[role="alert"]')?.textContent ?? '');
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
  await failNextPage();
  await row.click();
  await expect(said).toBeVisible();
  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  expect(seen[0]).toBe('');
  expect(seen.at(-1)).toBe('The rest of this listing could not be loaded.');
});

test('a page that comes by itself hands on the focus that Retry held', async ({ page }) => {
  await openApp(page, PAGE_OF_NINE);
  await page.evaluate(() => (window as unknown as TestWindow).__test.failNextPage());
  await sidePanel(page).locator('[data-row="MOCK000061"]').click();
  const retry = details(page).getByRole('button', { name: 'Retry' });
  await retry.focus();
  // The app asks again when the tab is returned to: Retry goes without having been pressed.
  await returnToTab(page);
  await expect(counter(page)).toHaveText('1 / 9');
  await expect(retry).toHaveCount(0);
  await expect(strip(page)).toBeFocused();
});

test('a page that comes by itself takes the focus from nowhere but Retry', async ({ page }) => {
  await openApp(page, PAGE_OF_NINE);
  await page.evaluate(() => (window as unknown as TestWindow).__test.failNextPage());
  await sidePanel(page).locator('[data-row="MOCK000061"]').click();
  const retry = details(page).getByRole('button', { name: 'Retry' });
  await retry.focus();
  const link = details(page).getByRole('link', { name: /Open on Portal Inmobiliario/ });
  await link.focus();
  await returnToTab(page);
  await expect(counter(page)).toHaveText('1 / 9');
  await expect(link).toBeFocused();
});

test('a listing without a cover says so until the pictures of its page are there', async ({
  page,
}) => {
  await openApp(page, PAGE_OF_NO_COVER);
  // What is under the strip each time the page changes, and whether the box says it is empty.
  await page.evaluate(() => {
    type Seen = { empty: boolean; top: number };
    const seen: Seen[] = [];
    (window as unknown as { seen: Seen[] }).seen = seen;
    new MutationObserver(() => {
      const box = document.querySelector('[aria-label="Pictures"]');
      const heading = document.querySelector('[aria-label="Listing details"] h2');
      if (box && heading) {
        seen.push({
          empty: box.querySelector('[role="img"][aria-label="No cover picture"]') !== null,
          top: heading.getBoundingClientRect().top,
        });
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
  await sidePanel(page).locator('[data-row="MOCK000015"]').click();
  await expect(counter(page)).toHaveText('1 / 19');
  const seen = await page.evaluate(
    () => (window as unknown as { seen: { empty: boolean; top: number }[] }).seen,
  );
  expect(seen[0]?.empty).toBe(true);
  expect(seen.at(-1)?.empty).toBe(false);
  expect(new Set(seen.map(({ top }) => top)).size).toBe(1);

  await expect(strip(page).getByRole('img', { name: /^Picture 1: / })).toBeVisible();
  await expect(strip(page).getByRole('img', { name: 'No cover picture' })).toHaveCount(0);
  expect(await places(page)).toEqual([1, 2]);
});

/** The names and the texts of a list of the panel, row by row. */
function pairs(list: Locator) {
  return list
    .locator(':scope > div')
    .evaluateAll((rows) =>
      rows.map((row) => [
        row.querySelector('dt')?.textContent,
        row.querySelector('dd')?.textContent,
      ]),
    );
}

test("the page's specifications are listed under the note as it states them, without the common expenses", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page, NINE);
  const lists = details(page).locator('dl');
  const specs = lists.nth(1);
  await expect(details(page).getByRole('heading', { name: 'Specifications' })).toBeVisible();
  await expect(lists).toHaveCount(2);
  await expect(lists.first()).toContainText('Bedrooms');

  // In the page's order and in its words, which are Spanish.
  expect(await pairs(specs)).toEqual([
    ['Superficie total', '54 m²'],
    ['Superficie útil', '46 m²'],
    ['Dormitorios', '1'],
    ['Baños', '2'],
    ['Estacionamientos', '0'],
    ['Bodegas', '0'],
    ['Número de piso de la unidad', '11'],
    ['Orientación', 'Surponiente'],
    ['Admite mascotas', 'Sí'],
  ]);
  await expect(specs).toHaveAttribute('lang', 'es');
  // The page states the common expenses too ("173.000 CLP"): they are with the price.
  await expect(details(page)).toContainText('Rent $940.000 + common expenses $173.000');
  await expect(details(page)).not.toContainText('Gastos comunes');
  // Under the facts and the note: they come later, and what is being typed must not move.
  const tops = await Promise.all(
    [lists.first(), details(page).getByRole('textbox', { name: 'Note' }), specs].map(
      async (part) => (await part.boundingBox())?.y ?? 0,
    ),
  );
  expect(tops).toEqual([...tops].sort((a, b) => a - b));

  // A text with the signs of markup is drawn as the text it is.
  await page.goto(THIRTY);
  const orientation = specs.locator('div', { hasText: 'Orientación' }).locator('dd');
  await expect(orientation).toHaveText('<b>Norte</b> & oriente');
  await expect(specs.locator('b')).toHaveCount(0);

  // A name the page states without a text keeps its line.
  await page.goto('/?id=MOCK000060');
  await expect(orientation).toHaveText('—');

  // The longest text the pipeline keeps (60 signs), all in one piece, breaks inside its line and
  // takes no room from its name. No listing of the mock states one: it is written into the line
  // here. Letters alone: a browser breaks a link by itself, after a `/` or a `-`.
  const lines = await orientation.evaluate((text) => {
    const line = text.parentElement as HTMLElement;
    const name = line.querySelector('dt') as HTMLElement;
    const oneLine = name.getBoundingClientRect().height;
    text.textContent = 'ejemplo'.repeat(9).slice(0, 60);
    const named = name.getBoundingClientRect();
    const stated = text.getBoundingClientRect();
    const whole = line.getBoundingClientRect();
    const box = line.closest('.overflow-y-auto') as HTMLElement;
    return {
      name: named.height / oneLine,
      textBreaks: stated.height > oneLine,
      inItsLine: named.right <= stated.left && stated.right <= whole.right,
      panelSideways: box.scrollWidth - box.clientWidth,
    };
  });
  expect(lines).toEqual({ name: 1, textBreaks: true, inItsLine: true, panelSideways: 0 });
  expect(errors).toEqual([]);
});
