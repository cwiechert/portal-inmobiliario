import { describe, expect, it } from 'vitest';
import { nextRowIndex } from './listKeyboard';

describe('nextRowIndex', () => {
  it('moves one row with the arrows', () => {
    expect(nextRowIndex('ArrowDown', 3, 10, 5)).toBe(4);
    expect(nextRowIndex('ArrowUp', 3, 10, 5)).toBe(2);
  });

  it('moves a page, stopping at the ends', () => {
    expect(nextRowIndex('PageDown', 3, 10, 5)).toBe(8);
    expect(nextRowIndex('PageDown', 8, 10, 5)).toBe(9);
    expect(nextRowIndex('PageUp', 3, 10, 5)).toBe(0);
  });

  it('jumps to the first and the last row', () => {
    expect(nextRowIndex('Home', 3, 10, 5)).toBe(0);
    expect(nextRowIndex('End', 3, 10, 5)).toBe(9);
  });

  it('is null when there is nowhere to go or the key is another one', () => {
    expect(nextRowIndex('ArrowUp', 0, 10, 5)).toBeNull();
    expect(nextRowIndex('ArrowDown', 9, 10, 5)).toBeNull();
    expect(nextRowIndex('Enter', 3, 10, 5)).toBeNull();
    expect(nextRowIndex('ArrowDown', 0, 0, 5)).toBeNull();
  });
});
