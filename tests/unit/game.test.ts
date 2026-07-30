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
import { withRolledDice } from '../fixtures/state';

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

  it("auto-selects 'bar' when the rolling side has bar checkers (2026-05-11 UX polish)", () => {
    // Place a white checker on the bar; rolling should auto-select 'bar'
    // so the human doesn't have to tap the bar before placing on a
    // re-entry point. Selecting anything else is illegal anyway under
    // bar-priority rules.
    const rng = seededRng(1);
    const base = initialGameState();
    const withBar = {
      ...base,
      board: {
        ...base.board,
        bar: { ...base.board.bar, white: 1 },
      },
    };
    const rolled = reduce(withBar, { type: 'RollDice' }, rng);
    expect(rolled.selection).toBe('bar');
  });

  it("does not auto-select 'bar' on a normal roll (no bar checkers)", () => {
    const rng = seededRng(1);
    const rolled = reduce(initialGameState(), { type: 'RollDice' }, rng);
    expect(rolled.selection).toBeNull();
  });
});

describe('state/game: MoveChecker', () => {
  const rng = seededRng(0);
  /**
   * Build a state whose dice make 24->23 (white, die=1) legal. Sprint 3
   * enforces legality so we have to give the reducer a die that fits.
   */
  function ready24to23(): ReturnType<typeof initialGameState> {
    return withRolledDice(1, 4);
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
    const base = withRolledDice(1, 4);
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
    // Force-known dice so a legal move is reachable regardless of seed.
    let s = withRolledDice(1, 4);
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
    const s0 = withRolledDice(3, 4, { board });
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 8, to: 5 }, rng);
    expect(s1.board.points[5]).toEqual({ count: 1, side: 'white' });
    expect(s1.board.points[8]).toEqual({ count: 0, side: null });
    expect(s1.board.bar.black).toBe(1);
    expect(s1.board.bar.white).toBe(0);
  });

  it('a non-hit move does not touch the bar', () => {
    const s0 = withRolledDice(1, 4);
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 24, to: 23 }, rng);
    expect(s1.board.bar).toEqual({ white: 0, black: 0 });
  });
});

describe('state/game: RollDice on a danced position (2026-06-07)', () => {
  it('keeps the dice visible; EndTurn stamps `lastTurnDanced`', () => {
    // White on bar, black has a closed home board so any roll dances.
    // 2026-06-07: dance no longer auto-passes. The player sees the
    // dice, then taps to commit EndTurn — which is what flips the
    // side and sets `lastTurnDanced`.
    let board = initialBoardEmpty();
    board = withChecker(board, 'white', 'bar');
    for (let p = 19; p <= 24; p++) {
      board = withChecker(board, 'black', p as 19 | 20 | 21 | 22 | 23 | 24);
      board = withChecker(board, 'black', p as 19 | 20 | 21 | 22 | 23 | 24);
    }
    const s0 = { ...initialGameState(), board };
    const rng = seededRng(123);
    const s1 = reduce(s0, { type: 'RollDice' }, rng);
    expect(s1.dice).not.toBeNull();
    expect(s1.sideToMove).toBe('white');
    expect(s1.lastTurnDanced).toBeNull();
    const s2 = reduce(s1, { type: 'EndTurn' }, rng);
    expect(s2.sideToMove).toBe('black');
    expect(s2.lastTurnDanced).toBe('white');
    expect(s2.moveLog[s2.moveLog.length - 1]).toBe('(no play)');
  });

  it('a fresh RollDice clears any stale lastTurnDanced flag from the prior turn', () => {
    // The dance notice is shown only between the dancing turn and the
    // next side's roll. RollDice scrubs the flag so the indicator
    // doesn't linger past the new side's first action.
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
    const s0 = withRolledDice(1, 6, { board });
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
    const s0 = withRolledDice(1, 6, { board });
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
    const s0 = withRolledDice(1, 6, { board });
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
    const s0 = withRolledDice(6, 5, { board });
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
    const s0 = withRolledDice(1, 4, {
      gameResult: { winner: 'white', loser: 'black', type: 'normal', points: 1 } as const,
    });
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

describe('state/game: Sprint 7 — match score accumulation', () => {
  function nearWinBoard(blackOff = 1): Board {
    let b = initialBoardEmpty();
    b = withChecker(b, 'white', 1);
    for (let i = 0; i < 14; i++) b = withChecker(b, 'white', 'off');
    for (let i = 0; i < blackOff; i++) b = withChecker(b, 'black', 'off');
    const remaining = 15 - blackOff;
    for (let i = 0; i < remaining; i++) b = withChecker(b, 'black', 24);
    return b;
  }

  it('initialGameState includes a default match (target 7, 0-0)', () => {
    const s = initialGameState();
    expect(s.match.target).toBe(7);
    expect(s.match.score).toEqual({ white: 0, black: 0 });
    expect(s.match.cubeValue).toBe(1);
  });

  it('a finished single game updates match.score for the winner', () => {
    const board = nearWinBoard(1);
    const s0 = withRolledDice(1, 6, { board });
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 1, to: 'off' }, rng);
    expect(s1.gameResult!.type).toBe('normal');
    expect(s1.match.score.white).toBe(1);
    expect(s1.match.score.black).toBe(0);
  });

  it('a gammon awards 2 points to match.score', () => {
    let board = initialBoardEmpty();
    board = withChecker(board, 'white', 1);
    for (let i = 0; i < 14; i++) board = withChecker(board, 'white', 'off');
    for (let i = 0; i < 15; i++) board = withChecker(board, 'black', 24);
    const s0 = withRolledDice(1, 6, { board });
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 1, to: 'off' }, rng);
    expect(s1.gameResult!.type).toBe('gammon');
    expect(s1.match.score.white).toBe(2);
  });

  it('a backgammon awards 3 points to match.score', () => {
    let board = initialBoardEmpty();
    board = withChecker(board, 'white', 1);
    for (let i = 0; i < 14; i++) board = withChecker(board, 'white', 'off');
    board = withChecker(board, 'black', 4);
    for (let i = 0; i < 14; i++) board = withChecker(board, 'black', 24);
    const s0 = withRolledDice(1, 6, { board });
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 1, to: 'off' }, rng);
    expect(s1.gameResult!.type).toBe('backgammon');
    expect(s1.match.score.white).toBe(3);
  });

  it('a non-finishing move does NOT update match.score', () => {
    const s0 = withRolledDice(1, 4);
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 24, to: 23 }, rng);
    expect(s1.gameResult).toBeNull();
    expect(s1.match.score).toEqual({ white: 0, black: 0 });
  });
});

describe('state/game: Sprint 7 — NewGame within and after a match', () => {
  function nearWinBoard(blackOff = 1): Board {
    let b = initialBoardEmpty();
    b = withChecker(b, 'white', 1);
    for (let i = 0; i < 14; i++) b = withChecker(b, 'white', 'off');
    for (let i = 0; i < blackOff; i++) b = withChecker(b, 'black', 'off');
    const remaining = 15 - blackOff;
    for (let i = 0; i < remaining; i++) b = withChecker(b, 'black', 24);
    return b;
  }

  it('NewGame between games preserves match.score', () => {
    const board = nearWinBoard(1);
    const s0 = withRolledDice(1, 6, { board });
    const rng = seededRng(0);
    // Finish a game — white wins 1.
    const s1 = reduce(s0, { type: 'MoveChecker', from: 1, to: 'off' }, rng);
    expect(s1.match.score.white).toBe(1);
    // Match target is 7 (default), so the match continues.
    // NewGame: board resets, but match.score is preserved.
    const s2 = reduce(s1, { type: 'NewGame' }, rng);
    expect(s2.gameResult).toBeNull();
    expect(s2.match.score).toEqual({ white: 1, black: 0 });
    expect(s2.match.target).toBe(7);
    // Board is back to starting position.
    expect(getPoint(s2.board, 24)).toEqual({ count: 2, side: 'white' });
    expect(s2.board.off.white).toBe(0);
  });

  it('NewGame after match-over resets the match score to 0-0', () => {
    // Use a 1-point match so a single normal win ends it.
    const board = nearWinBoard(1);
    const baseState = {
      ...initialGameState(),
      match: newMatchTarget(1),
    };
    const s0 = withRolledDice(1, 6, { ...baseState, board });
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 1, to: 'off' }, rng);
    expect(s1.gameResult).not.toBeNull();
    expect(s1.match.score.white).toBe(1);
    // Match is over (target=1).
    // NewGame should reset both the board AND the match score.
    const s2 = reduce(s1, { type: 'NewGame' }, rng);
    expect(s2.match.score).toEqual({ white: 0, black: 0 });
    expect(s2.match.target).toBe(1);
    expect(s2.gameResult).toBeNull();
    expect(getPoint(s2.board, 24)).toEqual({ count: 2, side: 'white' });
  });

  it('NewGame preserves humanSide and aiDifficulty (sanity)', () => {
    const board = nearWinBoard(1);
    const s0 = withRolledDice(1, 6, {
      board,
      humanSide: 'black',
      aiDifficulty: 'expert',
    });
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 1, to: 'off' }, rng);
    const s2 = reduce(s1, { type: 'NewGame' }, rng);
    expect(s2.humanSide).toBe('black');
    expect(s2.aiDifficulty).toBe('expert');
  });
});

describe('state/game: Sprint 7 — NewMatch always resets', () => {
  it('resets match.score to 0-0 mid-match', () => {
    const s0 = {
      ...initialGameState(),
      match: {
        target: 7,
        score: { white: 3, black: 5 },
        cubeValue: 1 as const,
        cubeOwner: 'center' as const,
        pendingOffer: null,
        isCrawfordGame: false,
        postCrawford: false,
      },
    };
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'NewMatch' }, rng);
    expect(s1.match.score).toEqual({ white: 0, black: 0 });
    expect(s1.match.target).toBe(7);
  });

  it('resets the board too', () => {
    let board = initialBoardEmpty();
    for (let i = 0; i < 15; i++) board = withChecker(board, 'white', 'off');
    const s0 = {
      ...initialGameState(),
      board,
      match: {
        target: 7,
        score: { white: 3, black: 5 },
        cubeValue: 1 as const,
        cubeOwner: 'center' as const,
        pendingOffer: null,
        isCrawfordGame: false,
        postCrawford: false,
      },
    };
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'NewMatch' }, rng);
    expect(getPoint(s1.board, 24)).toEqual({ count: 2, side: 'white' });
    expect(s1.board.off.white).toBe(0);
  });
});

describe('state/game: Sprint 7 — SetMatchTarget timing', () => {
  it('accepts a change before any game has finished', () => {
    const s0 = initialGameState();
    expect(s0.match.target).toBe(7);
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'SetMatchTarget', target: 3 }, rng);
    expect(s1.match.target).toBe(3);
  });

  it('rejects a change once the match score is non-zero (white scored)', () => {
    const s0 = {
      ...initialGameState(),
      match: {
        target: 7,
        score: { white: 1, black: 0 },
        cubeValue: 1 as const,
        cubeOwner: 'center' as const,
        pendingOffer: null,
        isCrawfordGame: false,
        postCrawford: false,
      },
    };
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'SetMatchTarget', target: 11 }, rng);
    expect(s1).toBe(s0);
    expect(s1.match.target).toBe(7);
  });

  it('rejects a change once the match score is non-zero (black scored)', () => {
    const s0 = {
      ...initialGameState(),
      match: {
        target: 7,
        score: { white: 0, black: 2 },
        cubeValue: 1 as const,
        cubeOwner: 'center' as const,
        pendingOffer: null,
        isCrawfordGame: false,
        postCrawford: false,
      },
    };
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'SetMatchTarget', target: 11 }, rng);
    expect(s1).toBe(s0);
  });

  it('rejects a non-finite or sub-1 target', () => {
    const s0 = initialGameState();
    const rng = seededRng(0);
    expect(reduce(s0, { type: 'SetMatchTarget', target: 0 }, rng)).toBe(s0);
    expect(reduce(s0, { type: 'SetMatchTarget', target: -3 }, rng)).toBe(s0);
    expect(reduce(s0, { type: 'SetMatchTarget', target: Number.NaN }, rng)).toBe(s0);
  });

  it('is a no-op when the target is already the requested value', () => {
    const s0 = initialGameState();
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'SetMatchTarget', target: 7 }, rng);
    expect(s1).toBe(s0);
  });

  it('floors a non-integer target', () => {
    const s0 = initialGameState();
    const rng = seededRng(0);
    const s1 = reduce(s0, { type: 'SetMatchTarget', target: 5.7 }, rng);
    expect(s1.match.target).toBe(5);
  });
});

// Helper for the "match-over reset" test above.
function newMatchTarget(target: number): {
  target: number;
  score: { white: 0; black: 0 };
  cubeValue: 1;
  cubeOwner: 'center';
  pendingOffer: null;
  isCrawfordGame: false;
  postCrawford: false;
} {
  return {
    target,
    score: { white: 0, black: 0 },
    cubeValue: 1,
    cubeOwner: 'center',
    pendingOffer: null,
    isCrawfordGame: false,
    postCrawford: false,
  };
}

describe('state/game: unknown action (exhaustiveness guard)', () => {
  it('returns the same state reference for an action outside the union', () => {
    const s = initialGameState();
    // Bypass the compile-time union to simulate a malformed / foreign
    // dispatch reaching the reducer at runtime. The default branch must
    // treat it as a no-op rather than returning undefined.
    const result = reduce(s, { type: 'NotARealAction' } as unknown as GameAction, seededRng(1));
    expect(result).toBe(s);
  });
});
