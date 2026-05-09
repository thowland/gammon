import { describe, it, expect } from 'vitest';
import {
  CHECKERS_PER_SIDE,
  checkerCount,
  emptyBoard,
  getPoint,
  initialBoard,
  isPointIndex,
  isPosition,
  moveOneChecker,
  placeChecker,
  removeChecker,
} from '../../src/rules/board';

describe('rules/board: shape and starting position', () => {
  it('has 25 entries (1..24 plus a sentinel index 0)', () => {
    expect(initialBoard().points).toHaveLength(25);
  });

  it('initial position places 15 checkers per side', () => {
    const b = initialBoard();
    expect(checkerCount(b, 'white')).toBe(CHECKERS_PER_SIDE);
    expect(checkerCount(b, 'black')).toBe(CHECKERS_PER_SIDE);
  });

  it('initial position has the textbook stacks', () => {
    const b = initialBoard();
    // White
    expect(getPoint(b, 24)).toEqual({ count: 2, side: 'white' });
    expect(getPoint(b, 13)).toEqual({ count: 5, side: 'white' });
    expect(getPoint(b, 8)).toEqual({ count: 3, side: 'white' });
    expect(getPoint(b, 6)).toEqual({ count: 5, side: 'white' });
    // Black
    expect(getPoint(b, 1)).toEqual({ count: 2, side: 'black' });
    expect(getPoint(b, 12)).toEqual({ count: 5, side: 'black' });
    expect(getPoint(b, 17)).toEqual({ count: 3, side: 'black' });
    expect(getPoint(b, 19)).toEqual({ count: 5, side: 'black' });
  });

  it('non-starting points are empty', () => {
    const b = initialBoard();
    const filled = new Set([24, 13, 8, 6, 1, 12, 17, 19]);
    for (let i = 1; i <= 24; i++) {
      if (filled.has(i)) continue;
      expect(getPoint(b, i as Parameters<typeof getPoint>[1])).toEqual({
        count: 0,
        side: null,
      });
    }
  });

  it('initial bar and off are zero per side', () => {
    const b = initialBoard();
    expect(b.bar).toEqual({ white: 0, black: 0 });
    expect(b.off).toEqual({ white: 0, black: 0 });
  });
});

describe('rules/board: emptyBoard', () => {
  it('has zero checkers anywhere', () => {
    const b = emptyBoard();
    expect(checkerCount(b, 'white')).toBe(0);
    expect(checkerCount(b, 'black')).toBe(0);
    expect(b.points).toHaveLength(25);
  });
});

describe('rules/board: type guards', () => {
  it('isPointIndex accepts 1..24, rejects 0/25/non-integer/Number outside', () => {
    expect(isPointIndex(1)).toBe(true);
    expect(isPointIndex(24)).toBe(true);
    expect(isPointIndex(0)).toBe(false);
    expect(isPointIndex(25)).toBe(false);
    expect(isPointIndex(1.5)).toBe(false);
    expect(isPointIndex(-3)).toBe(false);
  });

  it('isPosition accepts 1..24, "bar", "off"; rejects nonsense', () => {
    expect(isPosition(5)).toBe(true);
    expect(isPosition('bar')).toBe(true);
    expect(isPosition('off')).toBe(true);
    expect(isPosition('home')).toBe(false);
    expect(isPosition(0)).toBe(false);
    expect(isPosition(null)).toBe(false);
    expect(isPosition({})).toBe(false);
  });
});

describe('rules/board: placeChecker / removeChecker', () => {
  it('placeChecker adds to a numbered point preserving immutability', () => {
    const b = emptyBoard();
    const next = placeChecker(b, 'white', 13);
    expect(getPoint(next, 13)).toEqual({ count: 1, side: 'white' });
    expect(getPoint(b, 13)).toEqual({ count: 0, side: null }); // unchanged
  });

  it('placeChecker stacks same-side checkers', () => {
    let b = emptyBoard();
    b = placeChecker(b, 'white', 13);
    b = placeChecker(b, 'white', 13);
    b = placeChecker(b, 'white', 13);
    expect(getPoint(b, 13)).toEqual({ count: 3, side: 'white' });
  });

  it('placeChecker on opposing single replaces ownership (Sprint 2 simplification)', () => {
    let b = placeChecker(emptyBoard(), 'black', 5);
    expect(getPoint(b, 5)).toEqual({ count: 1, side: 'black' });
    b = placeChecker(b, 'white', 5);
    expect(getPoint(b, 5)).toEqual({ count: 1, side: 'white' });
  });

  it('placeChecker bumps bar / off counts', () => {
    const b1 = placeChecker(emptyBoard(), 'white', 'bar');
    expect(b1.bar).toEqual({ white: 1, black: 0 });
    const b2 = placeChecker(b1, 'black', 'off');
    expect(b2.off).toEqual({ white: 0, black: 1 });
  });

  it('removeChecker decrements count, removes side at zero', () => {
    let b = placeChecker(emptyBoard(), 'white', 5);
    b = placeChecker(b, 'white', 5);
    b = removeChecker(b, 'white', 5);
    expect(getPoint(b, 5)).toEqual({ count: 1, side: 'white' });
    b = removeChecker(b, 'white', 5);
    expect(getPoint(b, 5)).toEqual({ count: 0, side: null });
  });

  it('removeChecker throws when source has no matching checker', () => {
    const b = emptyBoard();
    expect(() => removeChecker(b, 'white', 5)).toThrow();
    expect(() => removeChecker(b, 'white', 'bar')).toThrow();
    expect(() => removeChecker(b, 'white', 'off')).toThrow();
  });

  it('removeChecker rejects opposing-side requests', () => {
    const b = placeChecker(emptyBoard(), 'black', 5);
    expect(() => removeChecker(b, 'white', 5)).toThrow();
  });

  it('placeChecker / removeChecker reject invalid positions', () => {
    expect(() =>
      placeChecker(emptyBoard(), 'white', 99 as unknown as Parameters<typeof placeChecker>[2])
    ).toThrow();
    expect(() =>
      removeChecker(emptyBoard(), 'white', 0 as unknown as Parameters<typeof removeChecker>[2])
    ).toThrow();
  });

  it('getPoint rejects out-of-range indices', () => {
    const b = emptyBoard();
    expect(() => getPoint(b, 0 as unknown as Parameters<typeof getPoint>[1])).toThrow();
    expect(() => getPoint(b, 25 as unknown as Parameters<typeof getPoint>[1])).toThrow();
  });
});

describe('rules/board: moveOneChecker', () => {
  it('moves a checker between two points', () => {
    let b = initialBoard();
    b = moveOneChecker(b, 'white', 24, 23);
    expect(getPoint(b, 24)).toEqual({ count: 1, side: 'white' });
    expect(getPoint(b, 23)).toEqual({ count: 1, side: 'white' });
  });

  it('moves to the bar', () => {
    let b = initialBoard();
    b = moveOneChecker(b, 'white', 24, 'bar');
    expect(b.bar.white).toBe(1);
    expect(getPoint(b, 24)).toEqual({ count: 1, side: 'white' });
  });

  it('moves from the bar to a numbered point', () => {
    let b = placeChecker(emptyBoard(), 'white', 'bar');
    b = moveOneChecker(b, 'white', 'bar', 5);
    expect(b.bar.white).toBe(0);
    expect(getPoint(b, 5)).toEqual({ count: 1, side: 'white' });
  });
});
