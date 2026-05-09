/**
 * Per-die legal-move generation for Gammon.
 *
 * Sprint 3 scope:
 *
 *   - Generate the set of legal **single-die** moves available given a
 *     board, a side to move, and the dice currently remaining.
 *   - Enforce direction per side. White moves from high-numbered points
 *     to low (24 -> 1, bears off from 1..6). Black moves from low to
 *     high (1 -> 24, bears off from 19..24). This convention is
 *     documented further in `src/rules/board.ts` and ADR-0004.
 *   - A destination point with two or more opposing checkers is
 *     blocked. Landing on a point with a single opposing checker (a
 *     blot) is *allowed* in Sprint 3 — the actual hit semantics
 *     (sending the blot to the bar) land in Sprint 4.
 *   - Bar entry takes priority. A player with checkers on the bar must
 *     enter all bar checkers before any other move is legal. Entering
 *     uses the standard mapping: a die `d` enters white onto point
 *     `25 - d` and black onto point `d`.
 *   - Forced higher die: if exactly one of two distinct dice is playable
 *     from the current position, only that die is reflected as legal,
 *     and where both choices would arise, the higher one wins.
 *   - Sprint 5 adds bear-off: when {@link canBearOff} is true (all 15
 *     of the side's checkers are in the home board), per-die moves
 *     ending in `to: 'off'` are returned by {@link legalMoves} via the
 *     {@link bearOffMoves} generator. The Sprint 4 turn-play search
 *     picks these up unchanged because the search treats `'off'` as a
 *     legal destination just like any other position.
 *
 * Architectural invariants (CLAUDE.md):
 *   - Pure module: no DOM, no React, no `localStorage`, no `window`.
 *   - No imports from `react`, `react-dom`, or anything in `src/ui/`.
 *   - The AI does not call this module yet, but when it does (Sprint 6)
 *     it must use the same public API as the human player. Don't add
 *     APIs that leak future-dice information.
 */

import { type Board, type PointIndex, type Position, type Side, isPointIndex } from './board';
import { bearOffMoves } from './bearOff';
import type { DieValue } from '../dice/dice';

/** A single-die move: pick up one checker at `from`, put it on `to`. */
export interface SingleMove {
  readonly from: Position;
  readonly to: Position;
  readonly die: DieValue;
}

/**
 * Movement direction per side.
 *
 *   - **White** moves from high points to low (`24 -> 1`); a die value
 *     `d` advances a white checker from `p` to `p - d`. White bears off
 *     from points 1..6.
 *   - **Black** moves from low points to high (`1 -> 24`); a die value
 *     `d` advances a black checker from `p` to `p + d`. Black bears off
 *     from points 19..24.
 *
 * Bar re-entry uses the same convention:
 *   - White enters onto `25 - d` (so a 1 enters on 24, a 6 on 19).
 *   - Black enters onto `d` (so a 1 enters on 1, a 6 on 6).
 */
export const DIRECTION: Readonly<Record<Side, -1 | 1>> = {
  white: -1,
  black: +1,
};

/**
 * Map a bar-entry die to the destination point for the given side.
 * Returns null when the die value is out of range.
 */
function barEntryDestination(side: Side, die: DieValue): PointIndex | null {
  const target = side === 'white' ? 25 - die : die;
  return isPointIndex(target) ? target : null;
}

/**
 * Read the count of `side`'s checkers at `pos` (point/bar/off).
 */
function ownedAt(board: Board, side: Side, pos: Position): number {
  if (pos === 'bar') return board.bar[side];
  if (pos === 'off') return board.off[side];
  const p = board.points[pos];
  if (!p || p.count === 0) return 0;
  return p.side === side ? p.count : 0;
}

/**
 * True iff the destination point is blocked for `side` — i.e. occupied
 * by two or more opposing checkers.
 */
function isBlocked(board: Board, side: Side, dest: PointIndex): boolean {
  const p = board.points[dest];
  if (!p) return false;
  if (p.count < 2) return false;
  return p.side !== null && p.side !== side;
}

/**
 * Compute the destination point for a non-bar, non-bear-off move.
 *
 * Returns null when the die would carry the checker off the board.
 * Sprint 5 routes the bear-off case through a dedicated generator
 * ({@link bearOffMoves}) because legality is gated on `canBearOff` and
 * the standard overshoot/exact-match rules are non-trivial.
 */
function pointDestination(side: Side, from: PointIndex, die: DieValue): PointIndex | null {
  const target = from + DIRECTION[side] * die;
  return isPointIndex(target) ? target : null;
}

/**
 * Distinct die values present in the supplied dice array, preserving
 * insertion order. Doubles collapse to a single value (the rules engine
 * already accepts a 4-long doubles array; per-die generation only cares
 * about the *distinct* face values when listing moves).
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
 * All bar-entry moves available for `side` given the supplied dice.
 *
 * Used both as the "you must enter first" path and as a building block
 * for {@link legalMoves}.
 */
function barEntryMoves(board: Board, side: Side, dice: ReadonlyArray<number>): SingleMove[] {
  if (board.bar[side] <= 0) return [];
  const out: SingleMove[] = [];
  for (const die of distinctDice(dice)) {
    const dest = barEntryDestination(side, die);
    if (dest === null) continue;
    if (isBlocked(board, side, dest)) continue;
    out.push({ from: 'bar', to: dest, die });
  }
  return out;
}

/**
 * All point-to-point moves available for `side` given the supplied
 * dice. Excludes bar-entry (those live in {@link barEntryMoves}) and
 * bear-off (Sprint 5).
 */
function pointMoves(board: Board, side: Side, dice: ReadonlyArray<number>): SingleMove[] {
  const out: SingleMove[] = [];
  const dies = distinctDice(dice);
  for (let i = 1 as number; i <= 24; i++) {
    const from = i as PointIndex;
    const occ = ownedAt(board, side, from);
    if (occ === 0) continue;
    for (const die of dies) {
      const dest = pointDestination(side, from, die);
      if (dest === null) continue; // off-board — bear-off lands in Sprint 5
      if (isBlocked(board, side, dest)) continue;
      out.push({ from, to: dest, die });
    }
  }
  return out;
}

/**
 * The set of legal single-die moves available **right now** given the
 * board, side to move, and dice remaining.
 *
 * The result is a flat list — one entry per (source, die) combination
 * that produces a legal landing point. Repeated equal die values
 * collapse to one face via {@link distinctDice}. Callers that want to
 * plan the whole turn (sequence of dice usage) need the turn-play
 * generator coming in Sprint 4; this function is the per-die primitive
 * that the UI uses for highlighting and the reducer uses for gating.
 *
 * Sprint 3 rule coverage:
 *   - **Direction.** Movement is constrained to {@link DIRECTION}; no
 *     backward moves are ever produced.
 *   - **Range.** A checker on point P moves to P ± die, never further.
 *   - **Blocked points.** A destination owned by the opponent with two
 *     or more checkers is excluded. A blot (single opposing checker)
 *     is allowed; hit semantics arrive in Sprint 4.
 *   - **Bar priority.** When the moving side has any checker on the
 *     bar, only bar-entry moves are returned. If no die enters, the
 *     result is empty — the turn is forfeit (full handling in Sprint
 *     4's turn-play search).
 *   - **Forced higher die (per-die form).** Implicitly satisfied: each
 *     entry in the returned list represents an independently legal
 *     single-die move. If only one of two distinct dice is playable,
 *     only entries with that die appear, so the reducer is forced to
 *     play it first. The full turn-level "play the higher die when
 *     only one die's worth of pips can be used across the entire turn"
 *     rule is enforced in Sprint 4.
 *   - **Bear-off (Sprint 5).** When `canBearOff` is true for the
 *     side-to-move, per-die moves with `to: 'off'` are appended via
 *     {@link bearOffMoves}. Implements the standard overshoot rule.
 */
export function legalMoves(board: Board, side: Side, dice: ReadonlyArray<number>): SingleMove[] {
  if (board.bar[side] > 0) {
    return barEntryMoves(board, side, dice);
  }
  // Sprint 5: when the side has all 15 checkers in the home board,
  // bear-off moves (`to: 'off'`) join the per-die move set. The
  // bear-off generator returns `[]` whenever bear-off legality
  // (`canBearOff`) is false, so this is a no-op in mid-game positions.
  return [...pointMoves(board, side, dice), ...bearOffMoves(board, side, dice)];
}

/**
 * The subset of {@link legalMoves} whose `from` matches the supplied
 * source. Used by the UI to drive tap-to-show-legal-destinations.
 */
export function legalDestinationsFrom(
  board: Board,
  side: Side,
  dice: ReadonlyArray<number>,
  from: Position
): SingleMove[] {
  return legalMoves(board, side, dice).filter((m) => m.from === from);
}

/**
 * True iff the (from, to) pair appears in the legal-move set for at
 * least one die value. Used by the reducer to validate a `MoveChecker`
 * action.
 */
export function isLegalMove(
  board: Board,
  side: Side,
  dice: ReadonlyArray<number>,
  from: Position,
  to: Position
): boolean {
  return legalMoves(board, side, dice).some((m) => m.from === from && m.to === to);
}

/**
 * Find the die value the player is using when moving from `from` to
 * `to` (returns null when no legal die exists). When two distinct dies
 * could each produce the same destination — possible only across
 * different sources, never from the same source for a single board
 * shape under a single roll — the lowest legal die is returned.
 *
 * The reducer uses this to subtract the consumed die from the
 * `remainingDice` array (Sprint 4 wiring; for Sprint 3 the reducer
 * simply tracks whether the move was legal at all).
 */
export function dieForMove(
  board: Board,
  side: Side,
  dice: ReadonlyArray<number>,
  from: Position,
  to: Position
): DieValue | null {
  const matches = legalMoves(board, side, dice).filter((m) => m.from === from && m.to === to);
  if (matches.length === 0) return null;
  return matches.reduce<DieValue>((acc, m) => (m.die < acc ? m.die : acc), matches[0]!.die);
}
