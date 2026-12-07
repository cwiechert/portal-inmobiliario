import { describe, expect, it } from 'vitest';
import {
  hasNote,
  inMineView,
  isKept,
  keptIds,
  type Mark,
  type Marks,
  MINE,
  marksCsv,
} from './marks';
import { listing } from './testListing';

const listed = { delisted_at: null };
const gone = { delisted_at: '2026-12-03T08:12:03' };
const favourite: Mark = { status: 'favorite', note: null };
const discarded: Mark = { status: 'discarded', note: null };
const noted: Mark = { status: null, note: 'Visit on Saturday' };
const cleared: Mark = { status: null, note: null };

describe('hasNote and isKept', () => {
  it('take a note of spaces alone for no note', () => {
    expect(hasNote(noted)).toBe(true);
    expect(hasNote({ status: null, note: '  \n ' })).toBe(false);
    expect(hasNote(cleared)).toBe(false);
    expect(hasNote(undefined)).toBe(false);
  });

  it('keep a favourite and a noted listing, not a discarded one', () => {
    expect(isKept(favourite)).toBe(true);
    expect(isKept(noted)).toBe(true);
    expect(isKept({ status: 'discarded', note: 'Too dark' })).toBe(true);
    expect(isKept(discarded)).toBe(false);
    expect(isKept(cleared)).toBe(false);
    expect(isKept(undefined)).toBe(false);
  });
});

describe('inMineView', () => {
  // Every view against every kind of listing: [listing, mark, the views that show it].
  const cases: [string, { delisted_at: string | null }, Mark | undefined, (string | null)[]][] = [
    ['listed, no mark', listed, undefined, [null, 'all']],
    ['listed, cleared mark', listed, cleared, [null, 'all']],
    ['listed favourite', listed, favourite, [null, 'fav', 'all']],
    ['listed with a note', listed, noted, [null, 'noted', 'all']],
    ['listed, discarded', listed, discarded, ['discarded', 'all']],
    [
      'listed, discarded with a note',
      listed,
      { status: 'discarded', note: 'Too dark' },
      ['noted', 'discarded', 'all'],
    ],
    ['gone, no mark', gone, undefined, []],
    ['gone favourite', gone, favourite, ['fav', 'all']],
    ['gone with a note', gone, noted, ['noted', 'all']],
    ['gone, discarded', gone, discarded, []],
  ];

  it.each(cases)('%s', (_name, row, mark, shownIn) => {
    for (const mine of [null, ...MINE]) {
      expect(inMineView(row, mark, mine), String(mine)).toBe(shownIn.includes(mine));
    }
  });
});

describe('keptIds', () => {
  it('lists the favourites and the noted listings in order', () => {
    const marks: Marks = new Map([
      ['C', favourite],
      ['A', noted],
      ['D', discarded],
      ['B', cleared],
    ]);
    expect(keptIds(marks)).toEqual(['A', 'C']);
  });
});

describe('marksCsv', () => {
  const byId = new Map([
    ['A', listing('A', -33.4, -70.6, { title: 'Flat, with a view', url: 'https://example.com/A' })],
    ['B', listing('B', -33.4, -70.6, { title: 'He said "bright"', delisted_at: gone.delisted_at })],
    ['E', listing('E', -33.4, -70.6, { title: '=HYPERLINK("https://evil.example")' })],
  ]);

  it('writes one line per listing with a status or a note, by id', () => {
    const marks: Marks = new Map([
      ['B', { status: 'favorite', note: 'Two lines\nof note' }],
      ['A', noted],
      ['C', discarded], // not loaded: the portal dropped it
      ['D', cleared], // nothing to say
    ]);
    expect(marksCsv(marks, byId)).toBe(
      [
        'listing_id,status,note,title,url,listed',
        'A,,Visit on Saturday,"Flat, with a view",https://example.com/A,yes',
        'B,favorite,"Two lines\nof note","He said ""bright""",,no',
        'C,discarded,,,,',
        '',
      ].join('\r\n'),
    );
  });

  it('keeps a spreadsheet from running a title or a note as a formula', () => {
    const marks: Marks = new Map([['E', { status: 'favorite', note: '+56 9 1234 5678' }]]);
    expect(marksCsv(marks, byId).split('\r\n')[1]).toBe(
      `E,favorite,'+56 9 1234 5678,"'=HYPERLINK(""https://evil.example"")",,yes`,
    );
  });

  it('is the header alone without marks', () => {
    expect(marksCsv(new Map(), byId)).toBe('listing_id,status,note,title,url,listed\r\n');
  });
});
