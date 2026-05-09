import type { ReactElement } from 'react';
import type { GameResult, GameResultType } from '../rules/win';
import { useGameDispatch, useGameState } from './GameProvider';

/**
 * Sprint 5 game-over panel.
 *
 * Renders a small panel/modal whenever `state.gameResult !== null`,
 * showing whether the human (assumed white per ADR-0006 — the human
 * plays white, AI plays black until Sprint 6 makes this configurable)
 * won or lost, the result type, the points awarded, and a New Game
 * button that dispatches `NewGame` to reset the board.
 *
 * Visual polish lives in Sprint 8; this component is intentionally
 * minimal: a div with text and a button. Tests assert on data-testid
 * attributes rather than colours/styles.
 */
export function GameOverPanel(): ReactElement | null {
  const state = useGameState();
  const dispatch = useGameDispatch();
  const result = state.gameResult;
  if (result === null) return null;
  const humanSide = 'white' as const;
  const humanWon = result.winner === humanSide;
  return (
    <div
      className="game-over-panel"
      role="dialog"
      aria-label="Game over"
      data-testid="game-over-panel"
      data-result-type={result.type}
      data-points={String(result.points)}
      data-winner={result.winner}
    >
      <p className="game-over-headline" data-testid="game-over-headline">
        {humanWon ? 'You won!' : 'You lost.'}
      </p>
      <p className="game-over-detail" data-testid="game-over-detail">
        {labelForType(result.type)} — {result.points} {result.points === 1 ? 'point' : 'points'}
      </p>
      <button
        type="button"
        onClick={() => dispatch({ type: 'NewGame' })}
        data-testid="new-game-button-panel"
      >
        New Game
      </button>
    </div>
  );
}

/** Map a `GameResult.type` to its human-friendly capitalised label. */
function labelForType(type: GameResultType): string {
  switch (type) {
    case 'normal':
      return 'Normal';
    case 'gammon':
      return 'Gammon';
    case 'backgammon':
      return 'Backgammon';
  }
}

/** Re-export of the result type for convenience by consumers/tests. */
export type { GameResult };
