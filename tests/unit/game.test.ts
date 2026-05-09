import { describe, it, expect } from 'vitest';
import {
  SCHEMA_VERSION,
  initialGameState,
  reduce,
  sideHasCheckerAt,
  type GameAction,
} from '../../src/state/game';
import { seededRng } from '../../src/dice/rng';
import {
  type Board,
  type Position,
  type Side,
  emptyBoard,
  getPoint,
  placeChecker,
} from '../../src/rules/board';

function initialBoardEmpty(): Board {
  return emptyBoard();
}
function withChecker(b: Board, side: Side, pos: Position): Board {
  return placeChecker(b, side, pos);
}

describe('state/game: initial state', () => {
  it('has the schema version pinned', () => {
    expect(initialGameState().schemaVersion).toBe(SCHEMA_VERSION);
  });
  it('white moves first; dice null; selection null', () => {
    const s = initialGameState();
    expect(s.sideToMove).toBe('white');
    expect(s.dice).toBeNull();
    expect(s.selection).toBeNull();
  });
});

describe('state/game: RollDice', () => {
  it('updates dice deterministically when given a seeded RNG', () => {
    const rng = seededRng(42);
    const s1 = reduce(initialGameState(), { type: 'RollDice' }, rng);
    expect(s1.dice).not.toBeNull();
    const d1 = s1.dice!.d1;
    const d2 = s1.dice!.d2;
    expect(d1).toBeGreaterThanOrEqual(1);
    expect(d1).toBeLessThanOrEqual(6);
    expect(d2).toBeGreaterThanOrEqual(1);
    expect(d2).toBeLessThanOrEqual(6);

    const rng2 = seededRng(42);
    const s2 = reduce(initialGameState(), { type: 'RollDice' }, rng2);
    expect(s2.dice).toEqual(s1.dice);
  });

  it('clears any selection on roll', () => {
    const rng = seededRng(1);
    let s = initialGameState();
    s = reduce(s, { type: 'SelectSource', position: 24 }, rng);
    expect(s.selection).toBe(24);
    s = reduce(s, { type: 'RollDice' }, rng);
    expect(s.selection).toBeNull();
  });
});

describe('state/game: MoveChecker', () => {
  const rng = seededRng(0);
  /**
   * Build a state whose dice make 24->23 (white, die=1) legal. Sprint 3
   * enforces legality so we have to give the reducer a die that fits.
   */
  function ready24to23(): ReturnType<typeof initialGameState> {
    return {
      ...initialGameState(),
      dice: { d1: 1, d2: 4 },
    };
  }

  it('moves a checker between two valid positions', () => {
    const s0 = ready24to23();
    const action: GameAction = { type: 'MoveChecker', from: 24, to: 23 };
    const s1 = reduce(s0, action, rng);
    expect(getPoint(s1.board, 24)).toEqual({ count: 1, side: 'white' });
    expect(getPoint(s1.board, 23)).toEqual({ count: 1, side: 'white' });
  });

  it('is a no-op when source has no checker of the moving side', () => {
    const s0 = ready24to23();
    // Point 1 has black checkers; white can't move from there.
    const s1 = reduce(s0, { type: 'MoveChecker', from: 1, to: 2 }, rng);
    expect(s1).toBe(s0);
  });

  it('is a no-op when source is empty', () => {
    const s0 = ready24to23();
    const s1 = reduce(s0, { type: 'MoveChecker', from: 5, to: 4 }, rng);
    expect(s1).toBe(s0);
  });

  it('is a no-op when from/to are not valid positions', () => {
    const s0 = ready24to23();
    const bad = { type: 'MoveChecker', from: 0, to: 25 } as unknown as GameAction;
    const s1 = reduce(s0, bad, rng);
    expect(s1).toBe(s0);
  });

  it('is a no-op when no dice have been rolled', () => {
    const s0 = initialGameState();
    const s1 = reduce(s0, { type: 'MoveChecker', from: 24, to: 23 }, rng);
    expect(s1).toBe(s0);
  });

  it('rejects an illegal destination (range / direction mismatch)', () => {
    const s0 = ready24to23();
    // White on 24 moving to 22 needs a 2; we only have 1 and 4.
    const s1 = reduce(s0, { type: 'MoveChecker', from: 24, to: 22 }, rng);
    expect(s1.board).toBe(s0.board);
  });

  it('clears selection when an illegal move is dispatched and selection was set', () => {
    const base = { ...initialGameState(), dice: { d1: 1, d2: 4 } as const };
    const sel = reduce(base, { type: 'SelectSource', position: 24 }, rng);
    const after = reduce(sel, { type: 'MoveChecker', from: 24, to: 22 }, rng);
    expect(after.selection).toBeNull();
    expect(after.board).toBe(sel.board);
  });
});

describe('state/game: SelectSource and tap-source-twice cancellation', () => {
  const rng = seededRng(0);
  it('selecting the same source twice cancels selection', () => {
    let s = initialGameState();
    s = reduce(s, { type: 'SelectSource', position: 24 }, rng);
    expect(s.selection).toBe(24);
    s = reduce(s, { type: 'SelectSource', position: 24 }, rng);
    expect(s.selection).toBeNull();
  });

  it('selecting a different source replaces the selection', () => {
    let s = initialGameState();
    s = reduce(s, { type: 'SelectSource', position: 24 }, rng);
    s = reduce(s, { type: 'SelectSource', position: 13 }, rng);
    expect(s.selection).toBe(13);
  });

  it('rejects a source that does not hold the side-to-move', () => {
    let s = initialGameState();
    // Point 1 has black checkers; white cannot select.
    s = reduce(s, { type: 'SelectSource', position: 1 }, rng);
    expect(s.selection).toBeNull();
  });

  it('rejects a non-position', () => {
    let s = initialGameState();
    s = reduce(s, { type: 'SelectSource', position: 99 } as unknown as GameAction, rng);
    expect(s.selection).toBeNull();
  });

  it('ClearSelection nulls a current selection and is a no-op when none', () => {
    const rng2 = seededRng(0);
    let s = initialGameState();
    s = reduce(s, { type: 'SelectSource', position: 24 }, rng2);
    s = reduce(s, { type: 'ClearSelection' }, rng2);
    expect(s.selection).toBeNull();
    const same = reduce(s, { type: 'ClearSelection' }, rng2);
    expect(same).toBe(s);
  });
});

describe('state/game: NewGame', () => {
  it('returns a fresh initial state', () => {
    const rng = seededRng(0);
    // Roll then dispatch a legal move (whichever die value lets 24 ->
    // (24-die) be legal). For seed 0 we control the dice ourselves to
    // keep this test independent of the seed schedule.
    let s = reduce(initialGameState(), { type: 'RollDice' }, rng);
    // Force-known dice so a legal move is reachable regardless of seed.
    s = { ...s, dice: { d1: 1, d2: 4 } };
    s = reduce(s, { type: 'MoveChecker', from: 24, to: 23 }, rng);
    expect(s.dice).not.toBeNull();
    s = reduce(s, { type: 'NewGame' }, rng);
    expect(s.dice).toBeNull();
    expect(s.selection).toBeNull();
    expect(getPoint(s.board, 24)).toEqual({ count: 2, side: 'white' });
  });
});

describe('state/game: sideHasCheckerAt', () => {
  it('reads from points, bar, and off correctly', () => {
    const s = initialGameState();
    expect(sideHasCheckerAt(s, 24)).toBe(true); // white starts on 24
    expect(sideHasCheckerAt(s, 1)).toBe(false); // black is on 1
    expect(sideHasCheckerAt(s, 'bar')).toBe(false);
    expect(sideHasCheckerAt(s, 'off')).toBe(false);
  });
});

describe('state/game: Sprint 4 — hit semantics via MoveChecker', () => {
  it('moving onto a blot sends the opposing checker to the bar', () => {
    // Build a board: white on point 8, black blot on point 5. Dice (3, 4)
    // gives white the legal 8 -> 5 move. The reducer should hit.
    let board = initialBoardEmpty();
    board = withChecker(board, 'white', 8);
    board = withChecker(board, 'black', 5);
    const s0 = {
      ...initialGameState(),
      board,
      dice: { d1: 3, d2: 4 } as const,
    };
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 8, to: 5 }, rng);
    expect(s1.board.points[5]).toEqual({ count: 1, side: 'white' });
    expect(s1.board.points[8]).toEqual({ count: 0, side: null });
    expect(s1.board.bar.black).toBe(1);
    expect(s1.board.bar.white).toBe(0);
  });

  it('a non-hit move does not touch the bar', () => {
    const s0 = { ...initialGameState(), dice: { d1: 1, d2: 4 } as const };
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 24, to: 23 }, rng);
    expect(s1.board.bar).toEqual({ white: 0, black: 0 });
  });
});

describe('state/game: Sprint 4 — RollDice on a danced position', () => {
  it('immediately ends the turn and stamps `lastTurnDanced`', () => {
    // White on bar, black has a closed home board so any roll dances.
    let board = initialBoardEmpty();
    board = withChecker(board, 'white', 'bar');
    for (let p = 19; p <= 24; p++) {
      board = withChecker(board, 'black', p as 19 | 20 | 21 | 22 | 23 | 24);
      board = withChecker(board, 'black', p as 19 | 20 | 21 | 22 | 23 | 24);
    }
    const s0 = { ...initialGameState(), board };
    // Seed RNG so we get *some* roll; the dance check ignores actual values.
    const rng = seededRng(123);
    const s1 = reduce(s0, { type: 'RollDice' }, rng);
    expect(s1.dice).toBeNull();
    expect(s1.sideToMove).toBe('black');
    expect(s1.lastTurnDanced).toBe('white');
  });

  it('a normal roll on a non-danced position clears any previous lastTurnDanced flag', () => {
    const s0 = { ...initialGameState(), lastTurnDanced: 'white' as const };
    const rng = seededRng(7);
    const s1 = reduce(s0, { type: 'RollDice' }, rng);
    expect(s1.lastTurnDanced).toBeNull();
  });
});

describe('state/game: Sprint 5 — bear-off and game-over flow', () => {
  function nearWinBoard(blackOff = 1): Board {
    let b = initialBoardEmpty();
    b = withChecker(b, 'white', 1);
    for (let i = 0; i < 14; i++) b = withChecker(b, 'white', 'off');
    for (let i = 0; i < blackOff; i++) b = withChecker(b, 'black', 'off');
    const remaining = 15 - blackOff;
    for (let i = 0; i < remaining; i++) b = withChecker(b, 'black', 24);
    return b;
  }

  it('bearing off the 15th white checker stamps a normal-win gameResult', () => {
    const board = nearWinBoard(1);
    const s0 = {
      ...initialGameState(),
      board,
      dice: { d1: 1, d2: 6 } as const,
    };
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 1, to: 'off' }, rng);
    expect(s1.board.off.white).toBe(15);
    expect(s1.gameResult).not.toBeNull();
    expect(s1.gameResult!.winner).toBe('white');
    expect(s1.gameResult!.type).toBe('normal');
    expect(s1.gameResult!.points).toBe(1);
  });

  it('bearing off the 15th white checker into a gammon scenario yields a gammon result', () => {
    let board = initialBoardEmpty();
    board = withChecker(board, 'white', 1);
    for (let i = 0; i < 14; i++) board = withChecker(board, 'white', 'off');
    // 0 off for black; all 15 black on point 24 (NOT in white's home).
    for (let i = 0; i < 15; i++) board = withChecker(board, 'black', 24);
    const s0 = { ...initialGameState(), board, dice: { d1: 1, d2: 6 } as const };
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 1, to: 'off' }, rng);
    expect(s1.gameResult!.type).toBe('gammon');
    expect(s1.gameResult!.points).toBe(2);
  });

  it('bearing off the 15th into a backgammon scenario yields a backgammon result', () => {
    let board = initialBoardEmpty();
    board = withChecker(board, 'white', 1);
    for (let i = 0; i < 14; i++) board = withChecker(board, 'white', 'off');
    // black: 0 off; one in white's home, rest on 24.
    board = withChecker(board, 'black', 4);
    for (let i = 0; i < 14; i++) board = withChecker(board, 'black', 24);
    const s0 = { ...initialGameState(), board, dice: { d1: 1, d2: 6 } as const };
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 1, to: 'off' }, rng);
    expect(s1.gameResult!.type).toBe('backgammon');
    expect(s1.gameResult!.points).toBe(3);
  });

  it('a normal bear-off that does not finish the game leaves gameResult null', () => {
    // White ready to bear off but with several checkers still home.
    let board = initialBoardEmpty();
    for (let i = 0; i < 3; i++) board = withChecker(board, 'white', 1);
    for (let i = 0; i < 3; i++) board = withChecker(board, 'white', 2);
    for (let i = 0; i < 3; i++) board = withChecker(board, 'white', 3);
    for (let i = 0; i < 2; i++) board = withChecker(board, 'white', 4);
    for (let i = 0; i < 2; i++) board = withChecker(board, 'white', 5);
    for (let i = 0; i < 2; i++) board = withChecker(board, 'white', 6);
    for (let i = 0; i < 15; i++) board = withChecker(board, 'black', 13);
    const s0 = { ...initialGameState(), board, dice: { d1: 6, d2: 5 } as const };
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 6, to: 'off' }, rng);
    expect(s1.board.off.white).toBe(1);
    expect(s1.gameResult).toBeNull();
  });

  it('rejects RollDice when gameResult is non-null (state unchanged)', () => {
    const board = nearWinBoard(1);
    const finished: Board = {
      ...board,
      points: board.points.map((p, i) => (i === 1 ? { count: 0, side: null } : p)),
      off: { ...board.off, white: 15 },
    };
    const s0 = {
      ...initialGameState(),
      board: finished,
      gameResult: { winner: 'white', loser: 'black', type: 'normal', points: 1 } as const,
    };
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'RollDice' }, rng);
    expect(s1).toBe(s0);
  });

  it('rejects MoveChecker when gameResult is non-null (state unchanged)', () => {
    const s0 = {
      ...initialGameState(),
      dice: { d1: 1, d2: 4 } as const,
      gameResult: { winner: 'white', loser: 'black', type: 'normal', points: 1 } as const,
    };
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 24, to: 23 }, rng);
    expect(s1).toBe(s0);
  });

  it('NewGame clears gameResult and resets the board to the starting position', () => {
    const board = nearWinBoard(1);
    const finished: Board = {
      ...board,
      points: board.points.map((p, i) => (i === 1 ? { count: 0, side: null } : p)),
      off: { ...board.off, white: 15 },
    };
    const s0 = {
      ...initialGameState(),
      board: finished,
      gameResult: { winner: 'white', loser: 'black', type: 'normal', points: 1 } as const,
    };
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'NewGame' }, rng);
    expect(s1.gameResult).toBeNull();
    expect(getPoint(s1.board, 24)).toEqual({ count: 2, side: 'white' });
    expect(s1.board.off.white).toBe(0);
    expect(s1.board.off.black).toBe(0);
  });
});
