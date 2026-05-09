import type { ReactElement } from 'react';
import { useGameDispatch, useGameState } from './GameProvider';

/**
 * Sprint 2 controls — just a Roll button and a New Game escape hatch.
 *
 * Disabled state: Sprint 2 leaves Roll always enabled (you can re-roll
 * at will). Sprint 3 will tighten this once "remaining dice" tracking
 * lands.
 *
 * Sprint 4 adds a minimal "danced" notice that surfaces when the
 * previous turn was forfeit because the rolling side was on the bar
 * and could not enter on either die. Sprint 8 will replace this with a
 * styled toast — for now it's a visible-on-screen span the e2e suite
 * can assert against.
 */
export function Controls(): ReactElement {
  const state = useGameState();
  const dispatch = useGameDispatch();
  return (
    <div className="controls" data-testid="controls">
      <button
        type="button"
        onClick={() => dispatch({ type: 'RollDice' })}
        data-testid="roll-button"
      >
        Roll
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
