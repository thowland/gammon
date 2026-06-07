/**
 * Unit tests for the speed-play reducer actions (ADR-0026):
 *   - `SpeedPlayTap` commits a single-die move from the tapped position
 *     using the left (next) die, falling back to the right die when the
 *     left die is unplayable from that source.
 *   - `FlipDice` swaps the next two dice so the right die becomes the
 *     "left" one — a no-op for doubles or when fewer than two dice
 *     remain.
 *
 * These tests exercise the reducer directly (pure module) without any
 * React or DOM involvement.
 */

import { describe, it, expect } from 'vitest';
import { initialGameState, reduce, type GameState } from '../../src/state/game';
import { seededRng } from '../../src/dice/rng';
import {
  type Board,
  type PointIndex,
  emptyBoard,
  getPoint,
  placeChecker,
} from '../../src/rules/board';
import type { DieValue } from '../../src/dice/dice';
import { withRolledDice } from '../fixtures/state';

const rng = seededRng(0);

function emptyBoardWith(
  whites: ReadonlyArray<readonly [PointIndex, number]>,
  blacks: ReadonlyArray<readonly [PointIndex, number]> = []
): Board {
  let b: Board = emptyBoard();
  for (const [pt, count] of whites) {
    for (let i = 0; i < count; i++) b = placeChecker(b, 'white', pt);
  }
  for (const [pt, count] of blacks) {
    for (let i = 0; i < count; i++) b = placeChecker(b, 'black', pt);
  }
  return b;
}

describe('reducer: SpeedPlayTap', () => {
  it('commits a single-die move using the left die', () => {
    // Standard starting position; white rolls 3,5. Tapping point 24 with
    // left=3 should move 24->21.
    const s0 = withRolledDice(3, 5);
    const s1 = reduce(s0, { type: 'SpeedPlayTap', position: 24 }, rng);
    expect(getPoint(s1.board, 24).count).toBe(1); // one of two consumed
    expect(getPoint(s1.board, 21)).toEqual({ count: 1, side: 'white' });
    // Left die (3) consumed; right die (5) remains.
    expect(s1.diceRemaining).toEqual([5]);
  });

  it('falls back to the right die when the left die is unplayable', () => {
    // White on point 6 only; black holds 5 and 4 (blocks). Rolls 5,3.
    // From 6: left die 5 -> 1 (open, legal). To force fallback, give
    // white a source where the left die is blocked but the right works.
    // Use: white on point 4; black makes a point on 1; black makes a
    // point on 3. Rolls 3,1: from 4, left=3 -> 1 (blocked). Right=1 -> 3
    // (blocked too). Try a clearer scenario:
    //   - White on point 4 only.
    //   - Black makes a point on 2 (blocked for white).
    //   - Black does NOT make a point on 3.
    //   - Rolls 2,1: left=2 -> 2 blocked; right=1 -> 3 open. Should
    //     fall back and consume the right die (1).
    const board = emptyBoardWith([[4, 1]], [[2, 2]]);
    const s0 = withRolledDice(2, 1, { board });
    const s1 = reduce(s0, { type: 'SpeedPlayTap', position: 4 }, rng);
    // White moved 4 -> 3 using the right die (1).
    expect(getPoint(s1.board, 4).count).toBe(0);
    expect(getPoint(s1.board, 3)).toEqual({ count: 1, side: 'white' });
    // Left die (2) remains; right die (1) consumed.
    expect(s1.diceRemaining).toEqual([2]);
  });

  it('is a no-op when neither die can move from the tapped source', () => {
    // White on point 4; black makes points on 1, 2, 3 — all blocked.
    // Rolls 3,1: nothing legal from 4.
    const board = emptyBoardWith(
      [[4, 1]],
      [
        [1, 2],
        [2, 2],
        [3, 2],
      ]
    );
    const s0 = withRolledDice(3, 1, { board });
    const s1 = reduce(s0, { type: 'SpeedPlayTap', position: 4 }, rng);
    expect(s1.board).toBe(s0.board);
    expect(s1.diceRemaining).toEqual([3, 1]);
  });

  it('is a no-op when the tapped source has no own checker', () => {
    const s0 = withRolledDice(3, 5);
    // Point 1 holds black; white can't tap there.
    const s1 = reduce(s0, { type: 'SpeedPlayTap', position: 1 }, rng);
    expect(s1).toBe(s0);
  });

  it('bears off when the left die exactly clears a home-board checker', () => {
    // Set up a clean bear-off: white has 1 checker on point 3, all others
    // are borne off. Rolls 3,1: tapping point 3 should bear off using the
    // left die.
    const board = emptyBoardWith([[3, 1]]);
    const boardWithOff: Board = { ...board, off: { white: 14, black: 0 } };
    const s0 = withRolledDice(3, 1, { board: boardWithOff });
    const s1 = reduce(s0, { type: 'SpeedPlayTap', position: 3 }, rng);
    expect(getPoint(s1.board, 3).count).toBe(0);
    expect(s1.board.off.white).toBe(15);
    expect(s1.diceRemaining).toEqual([1]);
  });

  it("enters from the bar via SpeedPlayTap('bar')", () => {
    // White has a checker on the bar; rolls 3,5. Tapping the bar should
    // use the left die (3) to enter on point 22 (white enters from 25
    // so 25 - 3 = 22).
    const board: Board = {
      ...emptyBoard(),
      bar: { white: 1, black: 0 },
    };
    const s0 = withRolledDice(3, 5, { board });
    const s1 = reduce(s0, { type: 'SpeedPlayTap', position: 'bar' }, rng);
    expect(s1.board.bar.white).toBe(0);
    expect(getPoint(s1.board, 22)).toEqual({ count: 1, side: 'white' });
  });

  it('on-bar: tap a target column to enter directly (2026-06-07)', () => {
    // White on bar; rolls 3,5. Tap point 20 — that's bar -> 20 with
    // die=5. The reducer infers the matching die without needing a flip.
    const board: Board = {
      ...emptyBoard(),
      bar: { white: 1, black: 0 },
    };
    const s0 = withRolledDice(3, 5, { board });
    const s1 = reduce(s0, { type: 'SpeedPlayTap', position: 20 }, rng);
    expect(s1.board.bar.white).toBe(0);
    expect(getPoint(s1.board, 20)).toEqual({ count: 1, side: 'white' });
    // Die 5 consumed; die 3 remains.
    expect(s1.diceRemaining).toEqual([3]);
  });

  it('on-bar: tap target column is a no-op when that entry point is closed', () => {
    // White on bar; black makes a point on 22 (blocked); rolls 3,5.
    // Tap point 22 — no legal entry there with any die. Reducer no-ops.
    const board = emptyBoardWith([], [[22, 2]]);
    const boardWithBar: Board = { ...board, bar: { white: 1, black: 0 } };
    const s0 = withRolledDice(3, 5, { board: boardWithBar });
    const s1 = reduce(s0, { type: 'SpeedPlayTap', position: 22 }, rng);
    expect(s1).toBe(s0);
  });

  it('does nothing while the AI is on move', () => {
    const base = withRolledDice(3, 5);
    const aiTurn: GameState = { ...base, sideToMove: 'black' };
    const s1 = reduce(aiTurn, { type: 'SpeedPlayTap', position: 1 }, rng);
    expect(s1).toBe(aiTurn);
  });

  it('does nothing before dice are rolled', () => {
    const s0 = initialGameState();
    const s1 = reduce(s0, { type: 'SpeedPlayTap', position: 24 }, rng);
    expect(s1).toBe(s0);
  });

  it('clears any pre-existing selection on commit', () => {
    const s0 = withRolledDice(3, 5);
    const sel = reduce(s0, { type: 'SelectSource', position: 24 }, rng);
    expect(sel.selection).toBe(24);
    const s1 = reduce(sel, { type: 'SpeedPlayTap', position: 24 }, rng);
    expect(s1.selection).toBeNull();
    expect(getPoint(s1.board, 21)).toEqual({ count: 1, side: 'white' });
  });

  it('UndoMove restores the pre-tap state', () => {
    const s0 = withRolledDice(3, 5);
    const s1 = reduce(s0, { type: 'SpeedPlayTap', position: 24 }, rng);
    const undone = reduce(s1, { type: 'UndoMove' }, rng);
    expect(undone.board).toEqual(s0.board);
    expect(undone.diceRemaining).toEqual([3, 5]);
  });
});

describe('reducer: FlipDice', () => {
  it('swaps the next two dice', () => {
    const s0 = withRolledDice(3, 5);
    expect(s0.diceRemaining).toEqual([3, 5]);
    const s1 = reduce(s0, { type: 'FlipDice' }, rng);
    expect(s1.diceRemaining).toEqual([5, 3]);
  });

  it('a second flip restores the original order', () => {
    const s0 = withRolledDice(3, 5);
    const s1 = reduce(s0, { type: 'FlipDice' }, rng);
    const s2 = reduce(s1, { type: 'FlipDice' }, rng);
    expect(s2.diceRemaining).toEqual([3, 5]);
  });

  it('is a no-op on doubles', () => {
    const s0 = withRolledDice(4, 4);
    const s1 = reduce(s0, { type: 'FlipDice' }, rng);
    expect(s1).toBe(s0);
  });

  it('is a no-op when fewer than two dice remain', () => {
    // After consuming one die, only one remains.
    const start = withRolledDice(3, 5);
    const afterOne: GameState = {
      ...start,
      diceRemaining: [3] as DieValue[],
    };
    const flipped = reduce(afterOne, { type: 'FlipDice' }, rng);
    expect(flipped).toBe(afterOne);
  });

  it('is a no-op before dice are rolled', () => {
    const s0 = initialGameState();
    const s1 = reduce(s0, { type: 'FlipDice' }, rng);
    expect(s1).toBe(s0);
  });

  it('does not push a turn-history snapshot', () => {
    const s0 = withRolledDice(3, 5);
    const before = s0.turnSnapshots.length;
    const s1 = reduce(s0, { type: 'FlipDice' }, rng);
    expect(s1.turnSnapshots.length).toBe(before);
  });

  it('after flip, a SpeedPlayTap uses the new left die', () => {
    // Starting position: 13 has 5 whites; both 13->8 (die=5) and 13->10
    // (die=3) are legal. Without flip, tapping 13 consumes left=3 -> 10.
    // After flip, tapping 13 consumes left=5 -> 8.
    const s0 = withRolledDice(3, 5);
    const flipped = reduce(s0, { type: 'FlipDice' }, rng);
    const moved = reduce(flipped, { type: 'SpeedPlayTap', position: 13 }, rng);
    // 13 -> 8 lands on white's own 3-stack -> now 4.
    expect(getPoint(moved.board, 8).count).toBe(4);
    expect(getPoint(moved.board, 8).side).toBe('white');
    expect(moved.diceRemaining).toEqual([3]);
  });
});
