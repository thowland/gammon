/**
 * Bear-off legality and move generation for Gammon.
 *
 * Sprint 5 scope:
 *
 *   - {@link canBearOff}: a side may bear off only when **all 15** of its
 *     checkers are in its home board. White's home is points 1..6; black's
 *     is points 19..24. Checkers on the bar or already off do not count
 *     as "in the home board" — a checker on the bar disqualifies bearing
 *     off entirely (you must enter first).
 *   - {@link bearOffMoves}: enumerate the per-die moves that send a
 *     checker to `'off'`. Implements the standard backgammon overshoot
 *     rule:
 *       - A die exactly equal to the distance from a home-board point
 *         to off bears that point's checker off.
 *       - A die *higher* than that distance bears off the *highest*
 *         occupied point IF no point higher than the die's exact match
 *         is occupied. (Phrased equivalently: a die `d` may be used
 *         as a bear-off only if no checker sits on a higher home-board
 *         point that the die can't reach by exact-match bearing off.)
 *       - A die *lower* than the highest occupied home-board point can
 *         only be used as a *within-home-board* move (handled already
 *         by {@link legalMoves} in `moves.ts`); it never bears off.
 *
 * The shape of the returned `SingleMove` matches the per-die move
 * generator's: the `to` field carries `'off'` instead of a numbered
 * destination. The Sprint 4 turn-play search picks these up via the
 * upgraded {@link legalMoves} (in `moves.ts`) — no special-casing
 * required at the search layer.
 *
 * Architectural invariants (CLAUDE.md):
 *   - Pure module: no DOM, no React, no `localStorage`, no `window`.
 *   - The AI (Sprint 6) consumes only this module's public API and the
 *     existing `moves.ts`/`turnPlay.ts` API. No internal hooks for the
 *     AI to "see" what the rules engine wouldn't otherwise allow.
 */

import { type Board, type PointIndex, type Side, isPointIndex } from './board';
import { type SingleMove } from './moves';
import type { DieValue } from '../dice/dice';

/**
 * Home-board point ranges per side.
 *
 *   - White's home is points 1..6. Distance to off from point `p` is `p`
 *     (a checker on point 6 needs a die of 6 to bear off; one on point 1
 *     needs a die of 1).
 *   - Black's home is points 19..24. Distance to off from point `p` is
 *     `25 - p` (point 19 needs a 6; point 24 needs a 1).
 */
const HOME_RANGE: Readonly<Record<Side, readonly [PointIndex, PointIndex]>> = {
  white: [1, 6],
  black: [19, 24],
};

/**
 * Distance, in pip-count, from `point` to off for the given side.
 *
 * Defined only when `point` is in `side`'s home board. The function
 * returns null for points outside the home — callers should not invoke
 * with such points; the null guard is defensive.
 */
function distanceToOff(side: Side, point: PointIndex): number | null {
  const [lo, hi] = HOME_RANGE[side];
  if (point < lo || point > hi) return null;
  return side === 'white' ? point : 25 - point;
}

/**
 * Distinct die values present in a dice array, preserving insertion
 * order. Doubles collapse to a single value — bear-off legality only
 * cares about the face values available, and the turn-play search
 * de-duplicates dice consumption itself.
 *
 * Local copy of the same helper in `moves.ts` to avoid coupling the two
 * modules across an internal helper. Both helpers have the same
 * semantics; if either changes, both must update together.
 */
function distinctDice(dice: ReadonlyArray<number>): DieValue[] {
  const seen = new Set<number>();
  const out: DieValue[] = [];
  for (const d of dice) {
    if (d < 1 || d > 6 || !Number.isInteger(d)) continue;
    if (seen.has(d)) continue;
    seen.add(d);
    out.push(d as DieValue);
  }
  return out;
}

/**
 * Count of `side`'s checkers strictly inside the home board (points
 * 1..6 for white, 19..24 for black). Bar and off do **not** contribute.
 */
function checkersInHome(board: Board, side: Side): number {
  const [lo, hi] = HOME_RANGE[side];
  let total = 0;
  for (let i = lo as number; i <= hi; i++) {
    const p = board.points[i];
    if (p && p.side === side) total += p.count;
  }
  return total;
}

/**
 * The highest-numbered (for white: largest pip-distance; for black:
 * smallest physical index but largest distance via 25-p) occupied
 * home-board point for `side`.
 *
 * Returns null when no home-board point is occupied — a state that
 * should only arise after the side has borne off all 15.
 */
function highestOccupiedHomePoint(board: Board, side: Side): PointIndex | null {
  const [lo, hi] = HOME_RANGE[side];
  if (side === 'white') {
    // White's "highest" pip-distance corresponds to the largest point
    // index (6 is furthest from off, 1 closest).
    for (let i = hi as number; i >= lo; i--) {
      const p = board.points[i];
      if (p && p.side === side && p.count > 0) return i as PointIndex;
    }
    return null;
  }
  // Black's "highest" pip-distance corresponds to the smallest point
  // index (19 furthest from off, 24 closest).
  for (let i = lo as number; i <= hi; i++) {
    const p = board.points[i];
    if (p && p.side === side && p.count > 0) return i as PointIndex;
  }
  return null;
}

/**
 * True iff `side` is permitted to bear off in the current position.
 *
 * The standard backgammon rule: every one of the 15 checkers must be
 * inside the player's home board. Equivalently, the count of home-
 * board checkers plus those already off must equal {@link CHECKERS_PER_SIDE}.
 * A checker on the bar disqualifies bearing off — entering first is
 * required, and bar entry is enforced separately by `legalMoves`.
 *
 * @param board current board state
 * @param side  the side considering bearing off
 */
export function canBearOff(board: Board, side: Side): boolean {
  if (board.bar[side] > 0) return false;
  const home = checkersInHome(board, side);
  const off = board.off[side];
  // 15 invariant: bar(0) + home + off + outside-home(0) = 15.
  // We already checked bar = 0; the only way home + off = 15 is if no
  // checkers sit outside the home board.
  return home + off === 15;
}

/**
 * The per-die bear-off moves available to `side` given the supplied
 * dice. Each returned `SingleMove` has `to: 'off'` and represents an
 * independently legal use of one die.
 *
 * Returns `[]` when {@link canBearOff} is false.
 *
 * Algorithm sketch:
 *
 *   For each distinct die `d`, walk the home-board points (in pip-
 *   distance order, lowest first). For a point at distance `dist`:
 *     - if `dist === d`: bear off from that point — exact-match.
 *     - if `dist < d` AND that point is the highest occupied home
 *       point: bear off (overshoot rule — die overshoots the lowest
 *       remaining checker).
 *     - if `dist > d`: skip — bearing off with a die smaller than the
 *       distance is never legal (the die can only be used as a regular
 *       within-home-board move, which `moves.ts` already exposes).
 *
 * The within-home-board move case (e.g. a die of 2 from point 5 to
 * point 3 while a checker sits on 6) is **not** a bear-off; it lives
 * in {@link legalMoves}. This module strictly produces `to: 'off'`
 * entries.
 */
export function bearOffMoves(board: Board, side: Side, dice: ReadonlyArray<number>): SingleMove[] {
  if (!canBearOff(board, side)) return [];
  const out: SingleMove[] = [];
  const dies = distinctDice(dice);
  const highest = highestOccupiedHomePoint(board, side);
  if (highest === null) return [];
  const highestDist = distanceToOff(side, highest);
  if (highestDist === null) return []; // unreachable — guarded above
  const [lo, hi] = HOME_RANGE[side];
  for (const die of dies) {
    // Walk home points in pip-distance order (1..die).
    // White: lower physical index = lower distance.
    // Black: higher physical index = lower distance.
    if (side === 'white') {
      for (let i = lo as number; i <= hi; i++) {
        const p = board.points[i];
        if (!p || p.side !== side || p.count === 0) continue;
        const dist = i; // distance to off for white
        if (!shouldBearOff(dist, die, highestDist)) continue;
        out.push({ from: i as PointIndex, to: 'off', die });
      }
    } else {
      for (let i = hi as number; i >= lo; i--) {
        const p = board.points[i];
        if (!p || p.side !== side || p.count === 0) continue;
        const dist = 25 - i; // distance to off for black
        if (!shouldBearOff(dist, die, highestDist)) continue;
        out.push({ from: i as PointIndex, to: 'off', die });
      }
    }
  }
  return out;
}

/**
 * Decide whether a checker at pip-distance `dist` from off may bear off
 * with a die of value `die`, given that the highest-occupied home-board
 * point sits at `highestDist` pip-distance.
 *
 *   - `dist === die`: exact-match, always legal.
 *   - `dist < die`:   die overshoots; legal only if the checker is on
 *                     the highest-occupied point (no higher checker the
 *                     die was meant to bear off first).
 *   - `dist > die`:   never a legal bear-off — the die isn't long enough
 *                     to reach off from this point. This case must be
 *                     filtered out so it doesn't generate spurious off
 *                     moves; the regular within-home-board move from
 *                     this point lives in `moves.ts`.
 */
function shouldBearOff(dist: number, die: number, highestDist: number): boolean {
  if (dist === die) return true;
  if (dist < die) return dist === highestDist;
  return false;
}

/**
 * Convenience: every legal *destination* for a bear-off move starting
 * at `from` for `side` under `dice`. Used by the UI to highlight the
 * off-tray when a home-board checker is selected and a bear-off move is
 * legal under one of the remaining dice.
 *
 * Currently always returns either `[]` or `['off']` (one logical
 * destination — the off-tray bucket). Kept as an array shape for
 * symmetry with {@link legalDestinationsFrom} in `moves.ts`.
 */
export function bearOffDestinationsFrom(
  board: Board,
  side: Side,
  dice: ReadonlyArray<number>,
  from: PointIndex
): Array<'off'> {
  if (!isPointIndex(from)) return [];
  return bearOffMoves(board, side, dice).some((m) => m.from === from) ? ['off'] : [];
}
