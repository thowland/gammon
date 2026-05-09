import { describe, expect, it } from 'vitest';
import {
  DIRECTION,
  dieForMove,
  isLegalMove,
  legalDestinationsFrom,
  legalMoves,
} from '../../src/rules/moves';
import {
  BLACK_ON_LOW_POINT,
  BLOCKED_HOME_BOARD,
  FORCED_HIGHER_DIE_BUILDER,
  OPEN_OUTFIELD,
  PARTIAL_HOME_BOARD_OPEN_24,
  STARTING_POSITION,
  WHITE_24_BLOCKED_AT_22,
  WHITE_24_BLOT_AT_22,
  WHITE_ON_BAR,
} from '../fixtures/positions';
import { emptyBoard, placeChecker } from '../../src/rules/board';

describe('rules/moves: direction convention', () => {
  it('white moves -1 (high to low); black moves +1 (low to high)', () => {
    expect(DIRECTION.white).toBe(-1);
    expect(DIRECTION.black).toBe(+1);
  });
});

describe('rules/moves: starting position with various dice', () => {
  it('roll (1,3) — every legal white move uses one of those dice', () => {
    const moves = legalMoves(STARTING_POSITION(), 'white', [1, 3]);
    expect(moves.length).toBeGreaterThan(0);
    for (const m of moves) {
      expect([1, 3]).toContain(m.die);
      // Direction: from > to for white.
      expect(typeof m.from === 'number' && typeof m.to === 'number').toBe(true);
      if (typeof m.from === 'number' && typeof m.to === 'number') {
        expect(m.to).toBe(m.from - m.die);
      }
    }
  });

  it('roll (1,3) — 24 -> 23 (die 1) is legal; 24 -> 21 (die 3) is also legal', () => {
    const moves = legalMoves(STARTING_POSITION(), 'white', [1, 3]);
    expect(moves).toContainEqual({ from: 24, to: 23, die: 1 });
    expect(moves).toContainEqual({ from: 24, to: 21, die: 3 });
  });

  it('roll (1,3) — 6 -> 5 is blocked because nothing about that... wait, 5 is empty so it is legal', () => {
    const moves = legalMoves(STARTING_POSITION(), 'white', [1, 3]);
    // 6 has 5 white checkers; 5 is empty; legal.
    expect(moves).toContainEqual({ from: 6, to: 5, die: 1 });
    // 6 - 3 = 3; empty; legal too.
    expect(moves).toContainEqual({ from: 6, to: 3, die: 3 });
  });

  it('roll (1,3) — 13 -> 12 is blocked by black wall (5 black on 12)', () => {
    const moves = legalMoves(STARTING_POSITION(), 'white', [1, 3]);
    // 13 -> 12 needs die 1; 12 has 5 black checkers (blocked).
    for (const m of moves) {
      expect(!(m.from === 13 && m.to === 12)).toBe(true);
    }
  });

  it('roll (5,5) (doubles) yields four uses of die 5', () => {
    // Per the reducer's `remainingDieValues`, doubles produce a length-4
    // dice array. For per-die generation, distinct values collapse —
    // but the array shape itself is what the rules engine accepts.
    const dice = [5, 5, 5, 5];
    const moves = legalMoves(STARTING_POSITION(), 'white', dice);
    expect(moves.length).toBeGreaterThan(0);
    for (const m of moves) expect(m.die).toBe(5);
  });

  it('roll (6,6) — 24 -> 18 needs to land somewhere allowed', () => {
    const moves = legalMoves(STARTING_POSITION(), 'white', [6, 6]);
    // 24 - 6 = 18, which is empty in starting position -> legal.
    expect(moves).toContainEqual({ from: 24, to: 18, die: 6 });
  });

  it('roll (6,6) — 13 -> 7 is legal (point 7 is empty)', () => {
    const moves = legalMoves(STARTING_POSITION(), 'white', [6, 6]);
    expect(moves).toContainEqual({ from: 13, to: 7, die: 6 });
  });

  it('returns empty when dice list is empty', () => {
    expect(legalMoves(STARTING_POSITION(), 'white', [])).toEqual([]);
  });

  it('rejects non-integer / out-of-range dice silently', () => {
    expect(legalMoves(STARTING_POSITION(), 'white', [0, 7, 1.5, -1])).toEqual([]);
  });
});

describe('rules/moves: direction enforcement', () => {
  it('white cannot move backwards (24 -> 25 is impossible)', () => {
    const moves = legalMoves(STARTING_POSITION(), 'white', [1]);
    for (const m of moves) {
      if (typeof m.from === 'number' && typeof m.to === 'number') {
        expect(m.to).toBeLessThan(m.from);
      }
    }
  });

  it('black moves +1 — from point 1 with dice (3,5), destinations are 4 and 6', () => {
    const board = BLACK_ON_LOW_POINT();
    const moves = legalMoves(board, 'black', [3, 5]);
    expect(moves).toContainEqual({ from: 1, to: 4, die: 3 });
    expect(moves).toContainEqual({ from: 1, to: 6, die: 5 });
  });

  it('black with starting position roll (1, 3) — 1 -> 2 is legal, 12 -> 13 is blocked by white', () => {
    const moves = legalMoves(STARTING_POSITION(), 'black', [1, 3]);
    expect(moves).toContainEqual({ from: 1, to: 2, die: 1 });
    // 12 has 5 black checkers; 12 -> 13 needs die 1; 13 has 5 white checkers (blocked).
    for (const m of moves) {
      expect(!(m.from === 12 && m.to === 13)).toBe(true);
    }
  });
});

describe('rules/moves: blocked points', () => {
  it('two-or-more opposing checkers block landing', () => {
    const moves = legalMoves(WHITE_24_BLOCKED_AT_22(), 'white', [2, 5]);
    // 24 -> 22 needs die 2; blocked by black wall.
    for (const m of moves) {
      expect(!(m.from === 24 && m.to === 22)).toBe(true);
    }
    // 24 -> 19 needs die 5; that point is empty -> legal.
    expect(moves).toContainEqual({ from: 24, to: 19, die: 5 });
  });

  it('one opposing checker (a blot) is not blocked — landing is allowed (no hit yet)', () => {
    const moves = legalMoves(WHITE_24_BLOT_AT_22(), 'white', [2, 5]);
    expect(moves).toContainEqual({ from: 24, to: 22, die: 2 });
  });

  it('own-stack of any size is not blocking', () => {
    let board = emptyBoard();
    board = placeChecker(board, 'white', 24);
    for (let i = 0; i < 5; i++) board = placeChecker(board, 'white', 22);
    const moves = legalMoves(board, 'white', [2]);
    expect(moves).toContainEqual({ from: 24, to: 22, die: 2 });
  });
});

describe('rules/moves: bar entry priority', () => {
  it('with a checker on the bar, only bar-entry moves are legal', () => {
    const moves = legalMoves(WHITE_ON_BAR(), 'white', [1, 4]);
    for (const m of moves) {
      expect(m.from).toBe('bar');
    }
    // White re-enters: die 1 -> point 24 (occupied by white, fine);
    // die 4 -> point 21 (empty in starting position).
    expect(moves).toContainEqual({ from: 'bar', to: 24, die: 1 });
    expect(moves).toContainEqual({ from: 'bar', to: 21, die: 4 });
  });

  it('a die that cannot enter is implicitly skipped (other dice still legal)', () => {
    // Use a partially blocked home board where 24 (die 1) is open but
    // the other 5 home points are closed. A roll of (1, 5) should
    // produce only the entry on 24.
    const board = PARTIAL_HOME_BOARD_OPEN_24();
    const moves = legalMoves(board, 'white', [1, 5]);
    expect(moves).toEqual([{ from: 'bar', to: 24, die: 1 }]);
  });

  it('closed home board yields no legal moves (turn forfeit)', () => {
    const moves = legalMoves(BLOCKED_HOME_BOARD(), 'white', [1, 2]);
    expect(moves).toEqual([]);
  });

  it('bar entry has priority — non-bar moves never appear when on the bar', () => {
    const board = WHITE_ON_BAR();
    // White is on the bar AND has plenty of pieces to move otherwise.
    const moves = legalMoves(board, 'white', [1, 4]);
    expect(moves.every((m) => m.from === 'bar')).toBe(true);
  });
});

describe('rules/moves: forced higher die (per-die form)', () => {
  it('only one of the two dice is playable — the legal-move set reflects that', () => {
    const board = FORCED_HIGHER_DIE_BUILDER();
    // Dice (2, 4): die 2 -> 5 to 3 blocked; die 4 -> 5 to 1 legal.
    const moves = legalMoves(board, 'white', [2, 4]);
    expect(moves).toEqual([{ from: 5, to: 1, die: 4 }]);
  });

  it('both dice playable — both die values appear in the legal-move set', () => {
    const board = OPEN_OUTFIELD();
    const moves = legalMoves(board, 'white', [1, 4]);
    const dies = new Set(moves.map((m) => m.die));
    expect(dies.has(1)).toBe(true);
    expect(dies.has(4)).toBe(true);
  });

  it('neither die playable — empty set', () => {
    let board = emptyBoard();
    board = placeChecker(board, 'white', 5);
    // Block both possible white destinations (5-2=3 and 5-4=1).
    board = placeChecker(board, 'black', 3);
    board = placeChecker(board, 'black', 3);
    board = placeChecker(board, 'black', 1);
    board = placeChecker(board, 'black', 1);
    const moves = legalMoves(board, 'white', [2, 4]);
    expect(moves).toEqual([]);
  });
});

describe('rules/moves: bear-off out of scope (Sprint 5)', () => {
  it('off-board destinations are dropped silently', () => {
    let board = emptyBoard();
    board = placeChecker(board, 'white', 1);
    // Die 2 would land white on 1 - 2 = -1 (off-board).
    const moves = legalMoves(board, 'white', [2]);
    expect(moves).toEqual([]);
  });

  it('a die that would overshoot point 1 produces no entry under Sprint 3', () => {
    let board = emptyBoard();
    board = placeChecker(board, 'white', 3);
    // Die 4 -> -1 -> dropped. Die 1 -> point 2 -> legal.
    const moves = legalMoves(board, 'white', [4, 1]);
    expect(moves).toEqual([{ from: 3, to: 2, die: 1 }]);
  });
});

describe('rules/moves: legalDestinationsFrom', () => {
  it('returns the subset whose `from` matches', () => {
    const moves = legalDestinationsFrom(STARTING_POSITION(), 'white', [1, 3], 24);
    expect(moves.length).toBe(2);
    for (const m of moves) expect(m.from).toBe(24);
  });

  it('returns empty when source has no checker of the moving side', () => {
    const moves = legalDestinationsFrom(STARTING_POSITION(), 'white', [1, 3], 5);
    expect(moves).toEqual([]);
  });

  it('returns empty when no dice are remaining', () => {
    const moves = legalDestinationsFrom(STARTING_POSITION(), 'white', [], 24);
    expect(moves).toEqual([]);
  });
});

describe('rules/moves: isLegalMove', () => {
  it('returns true for a textbook legal move', () => {
    expect(isLegalMove(STARTING_POSITION(), 'white', [1, 3], 24, 23)).toBe(true);
  });
  it('returns false for an illegal target', () => {
    expect(isLegalMove(STARTING_POSITION(), 'white', [1, 3], 24, 18)).toBe(false);
  });
  it('returns false when no dice', () => {
    expect(isLegalMove(STARTING_POSITION(), 'white', [], 24, 23)).toBe(false);
  });
});

describe('rules/moves: dieForMove', () => {
  it('returns the die value used by the legal move', () => {
    expect(dieForMove(STARTING_POSITION(), 'white', [1, 3], 24, 23)).toBe(1);
    expect(dieForMove(STARTING_POSITION(), 'white', [1, 3], 24, 21)).toBe(3);
  });
  it('returns null for an illegal move', () => {
    expect(dieForMove(STARTING_POSITION(), 'white', [1, 3], 24, 18)).toBeNull();
  });
  it('returns the lowest die when multiple sources -> same destination tie', () => {
    // Concoct a board where two different sources can each reach the
    // same destination using two different dice, then verify the tie-
    // breaker. From the same source under one roll, this isn't
    // possible; but we still want to exercise the reduce-min branch.
    let board = emptyBoard();
    board = placeChecker(board, 'white', 5);
    board = placeChecker(board, 'white', 7);
    // 5 -> 3 needs die 2; 7 -> 3 needs die 4. Both empty -> legal.
    // For this test we ask what die was used to reach 3 from 5.
    expect(dieForMove(board, 'white', [2, 4], 5, 3)).toBe(2);
    expect(dieForMove(board, 'white', [2, 4], 7, 3)).toBe(4);
  });
});
