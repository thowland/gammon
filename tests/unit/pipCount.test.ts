import { describe, expect, it } from 'vitest';
import { distanceToOff, pipCountFor, pipCounts } from '../../src/rules/pipCount';
import { emptyBoard, initialBoard } from '../../src/rules/board';

describe('pipCount: distance to off', () => {
  it('white distance is the point index', () => {
    expect(distanceToOff('white', 1)).toBe(1);
    expect(distanceToOff('white', 6)).toBe(6);
    expect(distanceToOff('white', 24)).toBe(24);
  });

  it('black distance is 25 - point index', () => {
    expect(distanceToOff('black', 24)).toBe(1);
    expect(distanceToOff('black', 19)).toBe(6);
    expect(distanceToOff('black', 1)).toBe(24);
  });

  it('out-of-range returns 0', () => {
    expect(distanceToOff('white', 0)).toBe(0);
    expect(distanceToOff('white', 25)).toBe(0);
    expect(distanceToOff('white', 1.5)).toBe(0);
  });
});

describe('pipCount: starting position', () => {
  it('starting pip count is 167-167', () => {
    const board = initialBoard();
    expect(pipCountFor(board, 'white')).toBe(167);
    expect(pipCountFor(board, 'black')).toBe(167);
  });

  it('pipCounts returns both sides at once', () => {
    const counts = pipCounts(initialBoard());
    expect(counts).toEqual({ white: 167, black: 167 });
  });
});

describe('pipCount: empty board', () => {
  it('empty board is 0-0', () => {
    const board = emptyBoard();
    expect(pipCountFor(board, 'white')).toBe(0);
    expect(pipCountFor(board, 'black')).toBe(0);
  });
});

describe('pipCount: bar adds 25', () => {
  it('white bar contributes 25 pips per checker', () => {
    const board = {
      ...emptyBoard(),
      bar: { white: 1, black: 0 },
    };
    expect(pipCountFor(board, 'white')).toBe(25);
    expect(pipCountFor(board, 'black')).toBe(0);
  });

  it('black bar contributes 25 pips per checker', () => {
    const board = {
      ...emptyBoard(),
      bar: { white: 0, black: 2 },
    };
    expect(pipCountFor(board, 'black')).toBe(50);
  });

  it('bar checkers stack on top of point checkers', () => {
    const base = emptyBoard();
    const points = base.points.slice();
    points[6] = { count: 5, side: 'white' };
    const board = {
      ...base,
      points,
      bar: { white: 1, black: 0 },
    };
    // 5 checkers on point 6 = 30 pips; bar = 25; total = 55.
    expect(pipCountFor(board, 'white')).toBe(55);
  });
});

describe('pipCount: off-tray contributes 0', () => {
  it('a side with all 15 borne off has pip count 0', () => {
    const board = {
      ...emptyBoard(),
      off: { white: 15, black: 0 },
    };
    expect(pipCountFor(board, 'white')).toBe(0);
  });
});

describe('pipCount: opposing checkers ignored', () => {
  it("doesn't count opposing checkers on a point", () => {
    const base = emptyBoard();
    const points = base.points.slice();
    points[6] = { count: 5, side: 'black' };
    const board = { ...base, points };
    expect(pipCountFor(board, 'white')).toBe(0);
    // Black on point 6 needs 19 pips per checker = 95.
    expect(pipCountFor(board, 'black')).toBe(95);
  });
});
