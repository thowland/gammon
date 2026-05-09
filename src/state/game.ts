/**
 * Gammon turn state — minimal reducer for Sprint 2.
 *
 * Sprint 2 scope:
 *   - Holds the board, side-to-move, current dice, and a schema version.
 *   - `RollDice` updates the dice via an injected RNG.
 *   - `MoveChecker` moves one checker between two positions, with NO
 *     legality check (any source with at least one of the moving side's
 *     checkers is acceptable; destination is unconditional).
 *
 * Pure module — no DOM, no React, no localStorage. The RNG is injected
 * by the consumer (the React provider in Sprint 2; tests pass a seeded RNG).
 *
 * Sprint 3+ will add: legal-move generation, dice-consumption tracking,
 * bar entry priority, hit detection, win checking. Keep this small.
 */

import {
  type Board,
  type Position,
  type Side,
  initialBoard,
  isPosition,
  moveOneChecker,
  getPoint,
} from '../rules/board';
import { type Dice, rollDice } from '../dice/dice';
import type { Rng } from '../dice/rng';

/**
 * Persistence schema version.
 *
 * Bump whenever the on-disk shape of `GameState` changes. `loadGame` in
 * `state/persistence.ts` returns null on mismatch and the app starts a
 * fresh game.
 */
export const SCHEMA_VERSION = 1;

/** The full in-memory state managed by the reducer. */
export interface GameState {
  readonly schemaVersion: typeof SCHEMA_VERSION;
  readonly board: Board;
  readonly sideToMove: Side;
  /** Null until the player rolls; reset to null after a checker moves in Sprint 2. */
  readonly dice: Dice | null;
  /**
   * Last selected source position (for click-and-click input).
   *
   * Held in state rather than in component state so the reducer can
   * implement the "tap source twice cancels" rule without UI logic.
   * Sprint 3 may move this back into component-local state once
   * legal-destination highlighting needs to share it; for now keeping it
   * here lets reducer tests cover the behaviour.
   */
  readonly selection: Position | null;
}

/** Default starting state for a fresh game. */
export function initialGameState(): GameState {
  return {
    schemaVersion: SCHEMA_VERSION,
    board: initialBoard(),
    // White moves first by convention; rules-engine "first roll wins
    // first move" lands in Sprint 3.
    sideToMove: 'white',
    dice: null,
    selection: null,
  };
}

/** All actions the reducer accepts. */
export type GameAction =
  | { type: 'RollDice' }
  | { type: 'MoveChecker'; from: Position; to: Position }
  | { type: 'SelectSource'; position: Position }
  | { type: 'ClearSelection' }
  | { type: 'NewGame' };

/**
 * Reduce one action. Pure — the RNG is the only side-channel and is
 * passed in explicitly so tests are deterministic.
 */
export function reduce(state: GameState, action: GameAction, rng: Rng): GameState {
  switch (action.type) {
    case 'RollDice': {
      const dice = rollDice(rng);
      return { ...state, dice, selection: null };
    }
    case 'MoveChecker': {
      const { from, to } = action;
      if (!isPosition(from) || !isPosition(to)) return state;
      // Sprint 2: source must have at least one of the moving side's
      // checkers. Destination is unrestricted.
      if (!sideHasCheckerAt(state, from)) return state;
      const board = moveOneChecker(state.board, state.sideToMove, from, to);
      return { ...state, board, selection: null };
    }
    case 'SelectSource': {
      const { position } = action;
      if (!isPosition(position)) return state;
      // Source-tap-twice cancels selection (PRD §3.4 hard requirement).
      if (state.selection === position) {
        return { ...state, selection: null };
      }
      // Only points with at least one of our checkers are selectable as
      // sources. Sprint 3 will tighten this with legal-destination
      // highlighting.
      if (!sideHasCheckerAt(state, position)) return state;
      return { ...state, selection: position };
    }
    case 'ClearSelection': {
      if (state.selection === null) return state;
      return { ...state, selection: null };
    }
    case 'NewGame': {
      return initialGameState();
    }
  }
}

/**
 * Does the side-to-move have at least one checker on `position`?
 *
 * Used as the only Sprint-2 legality gate: you can't pick up something
 * that isn't yours. Sprint 3 layers proper legal-move generation on top.
 */
export function sideHasCheckerAt(state: GameState, position: Position): boolean {
  const side = state.sideToMove;
  if (position === 'bar') return state.board.bar[side] > 0;
  if (position === 'off') return state.board.off[side] > 0;
  const p = getPoint(state.board, position);
  return p.count > 0 && p.side === side;
}
