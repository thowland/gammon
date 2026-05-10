/**
 * Shared test helpers for building `GameState` snapshots compatible with
 * Sprint 6's per-turn dice tracking.
 *
 * Many tests pre-Sprint 6 wrote `{...initialGameState(), dice: {d1, d2}}`
 * directly. After Sprint 6 the reducer expects `diceRemaining` to be
 * populated alongside `dice` (it's the source of truth for dice
 * consumption). This helper produces both in one call so test sites
 * don't repeat the dice-expansion logic.
 */

import { type GameState, initialGameState } from '../../src/state/game';
import type { DieValue } from '../../src/dice/dice';

/**
 * Build a `GameState` based on `initialGameState()` with a rolled dice
 * pair, properly populated `diceRemaining`, and a single start-of-turn
 * snapshot so Undo / Reset Turn behave as if `RollDice` had run.
 *
 * `overrides` is shallow-merged FIRST so the explicit dice/snapshot
 * fields take precedence — overrides set the board / sideToMove / etc.
 * but the dice fields are reliably populated.
 */
export function withRolledDice(
  d1: DieValue,
  d2: DieValue,
  overrides: Partial<GameState> = {}
): GameState {
  const base = initialGameState();
  const remaining: DieValue[] = d1 === d2 ? [d1, d1, d1, d1] : [d1, d2];
  const merged = { ...base, ...overrides };
  return {
    ...merged,
    dice: { d1, d2 },
    diceRemaining: remaining,
    turnSnapshots: [{ board: merged.board, diceRemaining: remaining }],
  };
}
