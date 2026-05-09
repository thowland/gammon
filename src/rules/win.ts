/**
 * Win detection and result classification for Gammon.
 *
 * Sprint 5 scope: detect when the current `Board` is in a game-over
 * state (some side has borne off all 15 checkers) and classify the
 * result per the standard rules:
 *
 *   - **Normal (1 point):** opponent has at least one checker borne off.
 *   - **Gammon (2 points):** opponent has zero borne off, AND no
 *     opposing checker sits in the winner's home board OR on the bar.
 *   - **Backgammon (3 points):** opponent has zero borne off, AND has
 *     at least one checker on the bar OR in the winner's home board.
 *
 * Architectural invariants (CLAUDE.md):
 *   - Pure module: no DOM, no React, no `localStorage`, no `window`.
 *   - Phase 1 has no doubling cube, so result `points` peak at 3.
 *
 * The `state/game.ts` reducer calls {@link checkGameOver} after every
 * move and stamps the result into `GameState.gameResult`, locking
 * further actions until `NewGame`.
 */

import { type Board, type PointIndex, type Side } from './board';

/** Point value carried by a normal/gammon/backgammon win. */
export type GameResultType = 'normal' | 'gammon' | 'backgammon';

/** Final result of a finished game. */
export interface GameResult {
  /** The side that bore off all 15 checkers. */
  readonly winner: Side;
  /** The other side. */
  readonly loser: Side;
  /** Classification (normal / gammon / backgammon). */
  readonly type: GameResultType;
  /** Score awarded for this game. 1 for normal, 2 for gammon, 3 for backgammon. */
  readonly points: 1 | 2 | 3;
}

/**
 * Total checkers per side. Mirrors {@link CHECKERS_PER_SIDE} in
 * `board.ts`; duplicated here as a literal so this module's public
 * surface is closed (no extra import for a constant the rules module
 * already exposes).
 */
const TOTAL_CHECKERS = 15;

/**
 * The home board point ranges. Kept locally rather than imported from
 * `bearOff.ts` so neither module depends on the other for shape data.
 */
const HOME_RANGE: Readonly<Record<Side, readonly [PointIndex, PointIndex]>> = {
  white: [1, 6],
  black: [19, 24],
};

/**
 * Check whether `board` represents a finished game. Returns the
 * {@link GameResult} when one side has borne off all 15 checkers; null
 * otherwise.
 *
 * The function is symmetric in the sides — it inspects both `off.white`
 * and `off.black` and reports the first one to hit 15. Both sides
 * cannot finish in the same turn under standard backgammon rules
 * (one side moves at a time), so the symmetry is purely defensive.
 */
export function checkGameOver(board: Board): GameResult | null {
  if (board.off.white === TOTAL_CHECKERS) {
    return classify(board, 'white', 'black');
  }
  if (board.off.black === TOTAL_CHECKERS) {
    return classify(board, 'black', 'white');
  }
  return null;
}

/**
 * Build the {@link GameResult} for a given winner. The classification
 * step inspects the loser's checkers:
 *
 *   - If the loser has any checker borne off, this is a **normal**
 *     win (1 point) regardless of position.
 *   - If the loser has zero borne off:
 *     - And has any checker on the bar OR any checker in the winner's
 *       home board, this is a **backgammon** (3 points).
 *     - Otherwise, this is a **gammon** (2 points).
 */
function classify(board: Board, winner: Side, loser: Side): GameResult {
  if (board.off[loser] > 0) {
    return { winner, loser, type: 'normal', points: 1 };
  }
  if (board.bar[loser] > 0 || hasCheckerIn(board, loser, HOME_RANGE[winner])) {
    return { winner, loser, type: 'backgammon', points: 3 };
  }
  return { winner, loser, type: 'gammon', points: 2 };
}

/**
 * True iff `side` has at least one checker on any point in the
 * inclusive `[lo, hi]` range.
 */
function hasCheckerIn(board: Board, side: Side, range: readonly [PointIndex, PointIndex]): boolean {
  const [lo, hi] = range;
  for (let i = lo as number; i <= hi; i++) {
    const p = board.points[i];
    if (p && p.side === side && p.count > 0) return true;
  }
  return false;
}
