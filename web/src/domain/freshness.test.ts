import { describe, expect, it } from 'vitest';
import { staleSince } from './freshness';

const NOW = '2026-12-16T09:58:08.842808';
const seen = (property_type: 'apartment' | 'house', last_seen_at: string | null) => ({
  property_type,
  last_seen_at,
});

describe('staleSince', () => {
  it('says nothing of listings seen in the last day and a half', () => {
    const rows = [
      seen('apartment', '2026-12-16T01:17:02.600011'),
      seen('house', '2026-12-14T21:58:08'),
      // One that the last runs did not find is old by itself, and the rest are not.
      seen('house', '2026-12-10T08:00:00'),
    ];
    expect(staleSince(rows, NOW)).toBeNull();
  });

  it('says when the last of them was seen once that is longer ago', () => {
    const rows = [
      seen('apartment', '2026-12-13T08:00:00'),
      seen('apartment', '2026-12-14T21:58:07'),
      seen('apartment', null),
    ];
    expect(staleSince(rows, NOW)).toEqual({ at: '2026-12-14T21:58:07', type: null });
  });

  it('says which kind is old when the other one is not', () => {
    const rows = [
      seen('apartment', '2026-12-16T01:17:02'),
      seen('house', '2026-12-13T01:20:00'),
      seen('house', '2026-12-12T01:20:00'),
    ];
    expect(staleSince(rows, NOW)).toEqual({ at: '2026-12-13T01:20:00', type: 'house' });
  });

  it('takes the oldest of the two when both are old', () => {
    const rows = [seen('apartment', '2026-12-12T01:00:00'), seen('house', '2026-12-13T01:00:00')];
    expect(staleSince(rows, NOW)).toEqual({ at: '2026-12-12T01:00:00', type: null });
  });

  it('says nothing without listings, or of listings that were never seen again', () => {
    expect(staleSince([], NOW)).toBeNull();
    expect(staleSince([seen('house', null)], NOW)).toBeNull();
  });
});
