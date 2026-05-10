import type { ReactElement } from 'react';
import { useGameDispatch, useGameState } from './GameProvider';
import { canExtendTurn } from '../state/game';
import { ALL_STRATEGY_IDS } from '../ai';
import type { AIStrategyId } from '../ai/strategy';

/**
 * Match-length options for the Sprint 7 selector. Odd numbers only
 * (no draws on a single-target match), capped at 11 — Sprint 8's full
 * settings panel can extend if needed.
 */
const MATCH_LENGTH_OPTIONS: readonly number[] = [1, 3, 5, 7, 9, 11];

/**
 * Sprint 6 controls.
 *
 * Adds Done / Undo / Reset Turn buttons on top of the existing Roll +
 * New Game pair. Also exposes the difficulty selector so a human can
 * pick the AI's strength.
 *
 * Disabled-state rules:
 *   - **Roll**: enabled iff `dice === null` AND it's the human's turn
 *     AND the game is not over.
 *   - **Done**: enabled iff `dice !== null` AND `canExtendTurn` is
 *     false (no further legal move available — either all dice used
 *     or the partial play has reached a dead end).
 *   - **Undo**: enabled iff at least one in-turn move has been made
 *     (`turnSnapshots.length >= 2`).
 *   - **Reset Turn**: enabled iff at least one in-turn move has been
 *     made (same predicate as Undo for now).
 *
 * Sprint 8 will polish the visual layout. Sprint 6 keeps everything in
 * a single horizontal flexbox so the e2e suite can hit the buttons via
 * data-testid.
 */
export function Controls(): ReactElement {
  const state = useGameState();
  const dispatch = useGameDispatch();
  const isHumanTurn = state.sideToMove === state.humanSide;
  const gameOver = state.gameResult !== null;

  const rollDisabled = state.dice !== null || !isHumanTurn || gameOver;
  const doneDisabled = state.dice === null || canExtendTurn(state) || !isHumanTurn || gameOver;
  const undoDisabled = state.turnSnapshots.length < 2 || !isHumanTurn || gameOver;
  const resetDisabled = state.turnSnapshots.length < 2 || !isHumanTurn || gameOver;
  // Sprint 7 / ADR-0008: match-length selector is only valid before
  // any game in the match has finished (score 0-0). Mid-match changes
  // would invalidate the running score against the target.
  const matchTargetDisabled = state.match.score.white !== 0 || state.match.score.black !== 0;

  return (
    <div className="controls" data-testid="controls">
      <button
        type="button"
        onClick={() => dispatch({ type: 'RollDice' })}
        data-testid="roll-button"
        disabled={rollDisabled}
      >
        Roll
      </button>
      <button
        type="button"
        onClick={() => dispatch({ type: 'EndTurn' })}
        data-testid="done-button"
        disabled={doneDisabled}
      >
        Done
      </button>
      <button
        type="button"
        onClick={() => dispatch({ type: 'UndoMove' })}
        data-testid="undo-button"
        disabled={undoDisabled}
      >
        Undo
      </button>
      <button
        type="button"
        onClick={() => dispatch({ type: 'ResetTurn' })}
        data-testid="reset-turn-button"
        disabled={resetDisabled}
      >
        Reset turn
      </button>
      <button
        type="button"
        onClick={() => dispatch({ type: 'NewGame' })}
        data-testid="new-game-button"
      >
        New Game
      </button>
      <span className="side-to-move" data-testid="side-to-move">
        Turn: {state.sideToMove}
      </span>
      <span className="ai-thinking" data-testid="ai-turn-indicator">
        {!isHumanTurn && !gameOver ? 'AI thinking...' : ''}
      </span>
      <label className="ai-difficulty">
        AI:{' '}
        <select
          data-testid="ai-difficulty-select"
          value={state.aiDifficulty}
          onChange={(e) =>
            dispatch({
              type: 'SetAIDifficulty',
              difficulty: e.target.value as AIStrategyId,
            })
          }
        >
          {ALL_STRATEGY_IDS.map((id) => (
            <option key={id} value={id}>
              {capitalise(id)}
            </option>
          ))}
        </select>
      </label>
      <label className="match-length">
        Match to:{' '}
        <select
          data-testid="match-length-select"
          value={state.match.target}
          disabled={matchTargetDisabled}
          onChange={(e) =>
            dispatch({
              type: 'SetMatchTarget',
              target: Number(e.target.value),
            })
          }
        >
          {MATCH_LENGTH_OPTIONS.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      {state.lastTurnDanced ? (
        <span
          className="danced-notice"
          data-testid="danced-notice"
          data-danced-side={state.lastTurnDanced}
        >
          {state.lastTurnDanced === 'white' ? 'White' : 'Black'} danced — turn forfeit
        </span>
      ) : null}
    </div>
  );
}

function capitalise(s: string): string {
  return s.length === 0 ? s : s[0]!.toUpperCase() + s.slice(1);
}
