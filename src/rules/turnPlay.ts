/**
 * Full-turn legal-play generation for Gammon.
 *
 * Sprint 4 scope:
 *
 *   - **Hitting.** {@link applySingleMove} applies a per-die move and, if
 *     the destination point holds exactly one opposing checker (a blot),
 *     sends that checker to the bar. The reducer in `state/game.ts`
 *     uses this in place of the old `moveOneChecker`.
 *   - **Dance.** {@link isDanced} detects the closed-board case where the
 *     player has any checker on the bar and cannot enter on either rolled
 *     die. The reducer treats this as an immediate turn forfeit and sets
 *     {@link GameState.lastTurnDanced} for the UI.
 *   - **Full turn-play search.** {@link legalTurnPlays} enumerates every
 *     legal sequence of dice usage for a `(board, side, dice)` triple,
 *     enforcing the must-use-max-dice and higher-die-when-only-one-die-
 *     playable rules at the *turn* level (not per-die). The search
 *     handles doubles by treating the rolled value as four individual
 *     dice.
 *   - **Show Moves API.** {@link distinctLegalEndPositions} returns the
 *     deduplicated set of resulting board positions with one
 *     representative path each.
 *
 * Algorithm sketch:
 *
 *   1. **Search.** A depth-first walk over per-die legal moves. At each
 *      node we read `legalMoves(board, side, remainingDice)` from the
 *      Sprint 3 generator, apply each, and recurse on the resulting
 *      board with one die removed. Leaves are turn-plays that can't
 *      extend.
 *   2. **Dedup.** Different paths can reach the same resulting board;
 *      we keep one path per resulting board (canonicalised via a stable
 *      string key over `points/bar/off`). This matches the PRD's "Show
 *      Moves displays distinct resulting positions, not paths".
 *   3. **Max-dice filter.** Compute `maxDiceUsed` over leaves; keep only
 *      the leaves that match it. Forces the player to consume as many
 *      dice as possible.
 *   4. **Higher-die filter.** When `maxDiceUsed` is one (i.e. no path
 *      can play both dice) AND the dice are mixed (not doubles) AND
 *      both dice values are individually playable, keep only the leaves
 *      that consumed the higher die. When only one die value is
 *      individually playable, the search has already restricted to it.
 *
 * Architectural invariants (CLAUDE.md):
 *   - Pure module: no DOM, no React, no `localStorage`, no `window`.
 *   - The AI (Sprint 6) consumes only this module's public API.
 *   - The "AI cannot cheat" guarantee depends on this module being
 *     deterministic in `(board, side, dice)` and not reading the RNG.
 */

import {
  type Board,
  type PointIndex,
  type Position,
  type Side,
  isPointIndex,
  removeChecker,
  placeChecker,
} from './board';
import { type SingleMove, legalMoves } from './moves';
import type { DieValue } from '../dice/dice';
import type { Dice } from '../dice/dice';

/** A fully searched single legal sequence of dice usage for a turn. */
export interface TurnPlay {
  /** Ordered moves played in turn-order. */
  readonly moves: ReadonlyArray<SingleMove>;
  /** Board state after every move has been applied. */
  readonly resultingBoard: Board;
  /** Die values consumed, in the order they were used. */
  readonly diceUsed: ReadonlyArray<DieValue>;
}

/** Result of {@link applySingleMove}: new board plus did-we-hit flag. */
export interface ApplyResult {
  readonly board: Board;
  /**
   * True iff a single opposing checker was sent to the bar by this
   * move. Hits are observable by the caller so the reducer can surface
   * them (animation, move log).
   */
  readonly hit: boolean;
}

/**
 * Apply one single-die move to `board` for `side`, with proper hit
 * semantics:
 *
 *   - Source is decremented (`removeChecker`).
 *   - If the destination is a numbered point holding exactly one
 *     opposing checker, the opposing checker is removed from the point
 *     and added to the opposing side's bar.
 *   - The moving side's checker is then placed on the destination.
 *
 * The caller is responsible for ensuring the move is legal — typically
 * via `legalMoves` or {@link legalTurnPlays}. Calling with an illegal
 * move will produce a board that violates rules-engine invariants.
 */
export function applySingleMove(board: Board, move: SingleMove, side: Side): ApplyResult {
  const opp: Side = side === 'white' ? 'black' : 'white';
  let next = removeChecker(board, side, move.from);
  let hit = false;
  if (typeof move.to === 'number' && isPointIndex(move.to)) {
    const dest = next.points[move.to as PointIndex];
    if (dest && dest.count === 1 && dest.side === opp) {
      // A hit: pick up the lone opposing blot, send it to the bar.
      next = removeChecker(next, opp, move.to);
      next = placeChecker(next, opp, 'bar');
      hit = true;
    }
  }
  next = placeChecker(next, side, move.to);
  return { board: next, hit };
}

/**
 * True iff `side` has at least one checker on the bar AND no rolled die
 * lets them enter the home board (every relevant entry point is
 * blocked).
 *
 * This is the "closed-board dance" case: the turn is immediately
 * forfeit. The reducer surfaces this by clearing the dice and
 * advancing the side-to-move; the UI sees `lastTurnDanced === side`.
 */
export function isDanced(board: Board, side: Side, dice: Dice): boolean {
  if (board.bar[side] <= 0) return false;
  // legalMoves with bar-priority returns only entry moves when on bar.
  const dieValues = expandDice(dice);
  const moves = legalMoves(board, side, dieValues);
  return moves.length === 0;
}

/**
 * Enumerate all legal turn-plays for `(board, side, dice)`.
 *
 * Returned plays have already been pruned by:
 *   - **Must use max dice** — only plays that consume the maximum
 *     possible number of dice are returned.
 *   - **Higher die forced** — when only one die's worth of pips can be
 *     played across the entire turn AND the two dice are different AND
 *     both dice values would otherwise be individually legal, only
 *     plays that consume the higher die are returned.
 *
 * Doubles produce up to four uses of the same value. The order in
 * which equal dice are consumed is irrelevant; we deduplicate by
 * resulting board.
 *
 * When the player is on the bar with no legal entry, the result is the
 * empty list (the reducer treats this as a dance / turn forfeit).
 */
export function legalTurnPlays(board: Board, side: Side, dice: Dice): TurnPlay[] {
  const plan = expandDice(dice);
  if (plan.length === 0) return [];

  // Every leaf produced by the recursive search.
  const leaves: TurnPlay[] = [];
  search(board, side, plan, [], [], leaves);

  // Deduplicate by resulting board — different orderings of the same
  // dice can reach the same position (especially with doubles).
  const dedup = dedupByBoard(leaves);

  // 3. Max-dice filter. If no leaf consumed any die at all, the player
  //    has no legal play and the result is empty. This also covers the
  //    dance case (entry forced but no entry legal).
  const maxDiceUsed = dedup.reduce((acc, p) => Math.max(acc, p.diceUsed.length), 0);
  if (maxDiceUsed === 0) return [];
  const maxFiltered = dedup.filter((p) => p.diceUsed.length === maxDiceUsed);

  // 4. Higher-die filter — only relevant when max dice used is 1 and
  //    the roll is not doubles. With doubles the four "dice" all share
  //    the same value, so the higher-die rule is trivially satisfied.
  if (maxDiceUsed !== 1 || dice.d1 === dice.d2) {
    return maxFiltered;
  }
  // Both dice individually playable iff each die value appears in some
  // single-die leaf (ignoring max filter). If only one die value
  // appears, the search has already eliminated the other.
  const playable = new Set<DieValue>();
  for (const p of dedup) {
    if (p.diceUsed.length >= 1) playable.add(p.diceUsed[0]!);
  }
  if (playable.size < 2) return maxFiltered;
  // Both dice values are individually playable — must play the higher.
  const higher = (dice.d1 > dice.d2 ? dice.d1 : dice.d2) as DieValue;
  return maxFiltered.filter((p) => p.diceUsed[0] === higher);
}

/**
 * Distinct resulting positions reachable by any legal turn-play, with
 * one representative path each. The order of the returned array
 * mirrors the discovery order of {@link legalTurnPlays}.
 *
 * UI consumers (Show Moves overlay, Sprint 8) want one arrow set per
 * unique end position; the AI (Sprint 6) wants all paths to evaluate
 * each candidate.
 */
export function distinctLegalEndPositions(
  board: Board,
  side: Side,
  dice: Dice
): Array<{ board: Board; representativePath: ReadonlyArray<SingleMove> }> {
  const plays = legalTurnPlays(board, side, dice);
  const seen = new Map<string, { board: Board; representativePath: ReadonlyArray<SingleMove> }>();
  for (const p of plays) {
    const key = boardKey(p.resultingBoard);
    if (!seen.has(key)) {
      seen.set(key, { board: p.resultingBoard, representativePath: p.moves });
    }
  }
  return [...seen.values()];
}

// --- internal helpers -------------------------------------------------

/**
 * Expand a `Dice` value into a flat list of die-faces representing all
 * dice still to play. Doubles play four times.
 */
function expandDice(dice: Dice): DieValue[] {
  if (dice.d1 === dice.d2) return [dice.d1, dice.d1, dice.d1, dice.d1];
  return [dice.d1, dice.d2];
}

/**
 * Recursive worker for {@link legalTurnPlays}.
 *
 * Walks every legal extension of the current partial play. Always
 * records the current node as a leaf candidate (so partial plays of
 * length 0..n appear), letting the post-filter prune to the must-use-
 * max set.
 */
function search(
  board: Board,
  side: Side,
  remaining: ReadonlyArray<DieValue>,
  movesSoFar: ReadonlyArray<SingleMove>,
  diceUsedSoFar: ReadonlyArray<DieValue>,
  out: TurnPlay[]
): void {
  // Always record the current state as a candidate (including length 0,
  // which represents "made no moves at all" — required to express the
  // "no legal play" outcome but pruned later by the max-dice filter).
  out.push({ moves: movesSoFar, resultingBoard: board, diceUsed: diceUsedSoFar });

  if (remaining.length === 0) return;

  // Build the set of distinct die values still to play. Per-die
  // generation in `legalMoves` collapses duplicates already, so we can
  // pass the full `remaining` array and rely on its `distinctDice`
  // logic.
  const moves = legalMoves(board, side, remaining);
  if (moves.length === 0) return;

  for (const move of moves) {
    const idx = remaining.indexOf(move.die);
    if (idx < 0) continue; // defensive — should not happen
    const nextRemaining = remaining.slice(0, idx).concat(remaining.slice(idx + 1));
    const { board: nextBoard } = applySingleMove(board, move, side);
    search(
      nextBoard,
      side,
      nextRemaining,
      [...movesSoFar, move],
      [...diceUsedSoFar, move.die],
      out
    );
  }
}

/**
 * Given a list of turn-plays, keep one representative per unique
 * `(resultingBoard, diceUsed.length)` combination. We bucket on
 * resultingBoard alone, but among ties we prefer the entry with the
 * most dice used so the max-dice filter sees a representative-best
 * count.
 */
function dedupByBoard(plays: TurnPlay[]): TurnPlay[] {
  const seen = new Map<string, TurnPlay>();
  for (const p of plays) {
    const key = boardKey(p.resultingBoard);
    const existing = seen.get(key);
    if (!existing || existing.diceUsed.length < p.diceUsed.length) {
      seen.set(key, p);
    }
  }
  return [...seen.values()];
}

/**
 * Stable canonical key for a board. Includes points 1..24, bar, and
 * off, all per-side. Two boards reachable by different paths produce
 * the same key iff they have the same checker layout.
 */
function boardKey(board: Board): string {
  const parts: string[] = [];
  for (let i = 1; i <= 24; i++) {
    const p = board.points[i];
    if (!p || p.count === 0) {
      parts.push('-');
    } else {
      parts.push(`${p.side === 'white' ? 'w' : 'b'}${p.count}`);
    }
  }
  parts.push(`bw${board.bar.white}bb${board.bar.black}`);
  parts.push(`ow${board.off.white}ob${board.off.black}`);
  return parts.join('|');
}

/**
 * Re-export of `Position` is omitted intentionally — turnPlay's public
 * API speaks in terms of `SingleMove` and `Board`, both already
 * exported from `./moves` and `./board` respectively. Adding a
 * re-export here would create two import paths for the same symbol.
 */
export type { Position };
