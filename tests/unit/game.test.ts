import { describe, it, expect } from 'vitest';
import {
  SCHEMA_VERSION,
  initialGameState,
  reduce,
  sideHasCheckerAt,
  type GameAction,
} from '../../src/state/game';
import { seededRng } from '../../src/dice/rng';
import { getPoint } from '../../src/rules/board';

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
