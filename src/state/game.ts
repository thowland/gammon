/**
 * Gammon turn state — reducer.
 *
 * Sprint 2 scope (delivered):
 *   - Board, side-to-move, current dice, schema version.
 *   - `RollDice` updates the dice via an injected RNG.
 *   - `MoveChecker` moves one checker between two positions.
 *   - `SelectSource`, `ClearSelection`, `NewGame`.
 *
 * Sprint 3 additions:
 *   - **Move legality is enforced** by `rules/moves.ts`. `MoveChecker`
 *     rejects illegal placements as a no-op (returns the prior state
 *     unchanged). The decision to surface "no-op" rather than an error
 *     is documented in ADR-0004 — the UI uses the rules-engine helpers
 *     directly to suppress illegal targets in the first place, so a
 *     reducer-level error path would only fire on a faulty caller.
 *   - **Bar-entry priority** is implicit in the rules engine: when a
 *     checker is on the bar, only bar-entry moves are legal, so the
 *     reducer cannot accept a non-entry move while the side has a bar
 *     checker.
 *
 * Sprint 4 additions:
 *   - **Hitting.** `MoveChecker` now routes through
 *     `rules/turnPlay#applySingleMove`, which sends a single opposing
 *     checker on the destination point to the bar.
 *   - **Dance forfeit.** `RollDice` consults `isDanced`; when the
 *     rolling side cannot enter on either die, the turn ends
 *     immediately: dice cleared, side-to-move advanced, and a
 *     transient `lastTurnDanced` field set to the side that just
 *     forfeited so the UI can flash a notice.
 *   - **Schema bump to 2** because `lastTurnDanced` extends the
 *     persisted shape. ADR-0005 documents the call.
 *
 * Sprint 5 additions:
 *   - **Game-over detection.** After every `MoveChecker`, the reducer
 *     calls `rules/win#checkGameOver`. If a side has borne off all 15
 *     checkers, the result (winner/loser/type/points) is stamped into
 *     `gameResult` and further `RollDice` / `MoveChecker` actions are
 *     rejected. `NewGame` clears the result and resets the board.
 *   - **Schema bump to 3** because `gameResult` extends the persisted
 *     shape. ADR-0006 documents the call.
 *
 * Pure module — no DOM, no React, no localStorage. The RNG is injected
 * by the consumer (the React provider; tests pass a seeded RNG).
 *
 * Sprint 6+ will add: per-die dice-consumption tracking, undo/done.
 * Keep this focused.
 */

import {
  type Board,
  type Position,
  type Side,
  initialBoard,
  isPosition,
  getPoint,
} from '../rules/board';
import { isLegalMove } from '../rules/moves';
import { applySingleMove, isDanced } from '../rules/turnPlay';
import { type GameResult, checkGameOver } from '../rules/win';
import { type Dice, rollDice } from '../dice/dice';
import type { Rng } from '../dice/rng';

/**
 * Persistence schema version.
 *
 * Bump whenever the on-disk shape of `GameState` changes. `loadGame` in
 * `state/persistence.ts` returns null on mismatch and the app starts a
 * fresh game.
 *
 * **History**
 *   - v1 (Sprint 2): `{ board, sideToMove, dice, selection }`.
 *   - v2 (Sprint 4): adds `lastTurnDanced: Side | null` so the UI can
 *     surface the closed-board forfeit. v1 saves are discarded by
 *     `loadGame`, which is the documented v1-mismatch behaviour.
 *   - v3 (Sprint 5): adds `gameResult: GameResult | null` so a finished
 *     game (15 checkers borne off) can lock further moves and surface
 *     the result panel. v2 saves are discarded by `loadGame`.
 */
export const SCHEMA_VERSION = 3;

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
  /**
   * The side whose previous turn was forfeited because of a closed-
   * board "dance" (bar checker, all six entry points blocked). Cleared
   * on any subsequent action other than the dance itself. The UI uses
   * this to flash a transient notice; persistence retains it across
   * reloads so refreshing the page mid-dance doesn't lose the cue.
   */
  readonly lastTurnDanced: Side | null;
  /**
   * Result of the finished game, or `null` while the game is in
   * progress. Set by the reducer after a `MoveChecker` that bears off
   * the last checker. Once non-null, `RollDice` and `MoveChecker` are
   * rejected — only `NewGame` clears it back to null.
   *
   * Sprint 7 will introduce match-level scoring; Sprint 5's reducer is
   * single-game only and resets the board on `NewGame`.
   */
  readonly gameResult: GameResult | null;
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
    lastTurnDanced: null,
    gameResult: null,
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
      // Sprint 5: once the game is over, lock further state changes
      // (other than NewGame). The Roll button is hidden by the UI in
      // this case, but the reducer still gates defensively.
      if (state.gameResult !== null) return state;
      const dice = rollDice(rng);
      // Sprint 4: if the rolling side has any checker on the bar AND
      // no rolled die can enter, the turn is immediately forfeit.
      // We surface this by clearing dice, advancing the side to move,
      // and stamping `lastTurnDanced` for the UI's transient notice.
      if (isDanced(state.board, state.sideToMove, dice)) {
        return {
          ...state,
          dice: null,
          selection: null,
          sideToMove: state.sideToMove === 'white' ? 'black' : 'white',
          lastTurnDanced: state.sideToMove,
        };
      }
      return { ...state, dice, selection: null, lastTurnDanced: null };
    }
    case 'MoveChecker': {
      // Sprint 5: lock during game-over.
      if (state.gameResult !== null) return state;
      const { from, to } = action;
      if (!isPosition(from) || !isPosition(to)) return state;
      // Sprint 3: source must hold our checker AND the (from, to) pair
      // must be a legal move under the rules engine. If no dice are
      // rolled yet, no move is legal.
      if (!sideHasCheckerAt(state, from)) return state;
      const dice = remainingDieValues(state.dice);
      if (!isLegalMove(state.board, state.sideToMove, dice, from, to)) {
        // Illegal move: surface as a no-op (state unchanged but
        // selection cleared so the UI returns to a neutral state).
        // ADR-0004 records the reasoning.
        if (state.selection === null) return state;
        return { ...state, selection: null };
      }
      // Sprint 4: route through `applySingleMove` so a landing on a
      // single opposing blot sends that checker to the bar.
      const die = dieForLegalMove(state, from, to);
      if (die === null) return state; // unreachable given isLegalMove
      const { board } = applySingleMove(state.board, { from, to, die }, state.sideToMove);
      // Sprint 5: after every move, check whether the moving side has
      // borne off all 15 checkers. If so, classify the result and
      // stamp it into state — further `RollDice` / `MoveChecker`
      // actions are rejected until `NewGame`.
      const gameResult = checkGameOver(board);
      return {
        ...state,
        board,
        selection: null,
        lastTurnDanced: null,
        gameResult,
      };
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
 * The die value used by a `(from -> to)` move under the current state.
 *
 * Local helper so the reducer doesn't need to depend on
 * `rules/moves#dieForMove`'s tie-break details — it only cares that
 * *some* die is consumed. Returns null when no legal die exists.
 */
function dieForLegalMove(
  state: GameState,
  from: Position,
  to: Position
): 1 | 2 | 3 | 4 | 5 | 6 | null {
  const dice = remainingDieValues(state.dice);
  if (dice.length === 0) return null;
  // Match the lowest-die-first tie-break used elsewhere; the actual
  // value chosen doesn't affect hit semantics.
  const candidates: number[] = [];
  for (const d of dice) {
    if (!candidates.includes(d) && d >= 1 && d <= 6) candidates.push(d);
  }
  for (const d of candidates) {
    if (isLegalMove(state.board, state.sideToMove, [d], from, to)) {
      return d as 1 | 2 | 3 | 4 | 5 | 6;
    }
  }
  return null;
}

/**
 * Does the side-to-move have at least one checker on `position`?
 *
 * Used as a precondition gate: you can't pick up something that isn't
 * yours. Move legality (range, blocking, bar priority) is then checked
 * by `rules/moves.ts`.
 */
export function sideHasCheckerAt(state: GameState, position: Position): boolean {
  const side = state.sideToMove;
  if (position === 'bar') return state.board.bar[side] > 0;
  if (position === 'off') return state.board.off[side] > 0;
  const p = getPoint(state.board, position);
  return p.count > 0 && p.side === side;
}

/**
 * The currently remaining die values, expanded for the doubles case.
 *
 * Sprint 3 uses both dice as still-available on every move (turn-level
 * dice-consumption tracking arrives in Sprint 4). Until then this
 * helper exists primarily so the rules-engine integration matches the
 * shape `rules/moves.ts` expects (`number[]`), and so callers in the UI
 * have a single canonical way to derive "what dice are left to play".
 */
export function remainingDieValues(dice: Dice | null): number[] {
  if (dice === null) return [];
  if (dice.d1 === dice.d2) {
    // Doubles play four times — the rules engine de-duplicates
    // distinct die values so passing four copies vs. one copy of the
    // same value is equivalent for legality, but we expand to four to
    // match the contract for Sprint 4 turn-play search.
    return [dice.d1, dice.d1, dice.d1, dice.d1];
  }
  return [dice.d1, dice.d2];
}
