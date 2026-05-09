import type { ReactElement } from 'react';
import { useGameDispatch, useGameState } from './GameProvider';

/**
 * Sprint 2 controls — just a Roll button and a New Game escape hatch.
 *
 * Disabled state: Sprint 2 leaves Roll always enabled (you can re-roll
 * at will). Sprint 3 will tighten this once "remaining dice" tracking
 * lands.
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
    </div>
  );
}
