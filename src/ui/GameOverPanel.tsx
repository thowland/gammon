import { useRef, type ReactElement } from 'react';
import type { GameResult, GameResultType } from '../rules/win';
import { isMatchOver, matchWinner } from '../rules/match';
import { useGameDispatch, useGameState } from './GameProvider';
import { useFocusTrap } from './useFocusTrap';

/**
 * Game-over / match-over panel.
 *
 * Sprint 5 introduced the original single-game flavour. Sprint 7
 * extends it with a match-over flavour:
 *
 *   1. **Game over, match continues** — shown when a game just
 *      finished (`gameResult !== null`) but the match has not reached
 *      its target. CTA: "Continue" -> `NewGame` (which preserves the
 *      match score).
 *   2. **Match over** — shown when a game finished AND the match has
 *      reached its target (one side's score >= target). CTA: "New
 *      Match" -> `NewGame` again (which, when the match is over,
 *      starts a fresh match — see ADR-0008).
 *
 * The panel is invisible while a game is in progress.
 */
export function GameOverPanel(): ReactElement | null {
  const state = useGameState();
  const dispatch = useGameDispatch();
  const dialogRef = useRef<HTMLDivElement>(null);
  const result = state.gameResult;
  // Sprint 10: trap focus inside the panel while a result is showing,
  // so keyboard users can immediately Tab to the New Game button. The
  // hook is a no-op when `result === null`.
  useFocusTrap(dialogRef, result !== null);
  if (result === null) return null;

  const matchOver = isMatchOver(state.match);
  const winnerSide = matchOver ? matchWinner(state.match) : null;
  const humanSide = state.humanSide;

  if (matchOver && winnerSide !== null) {
    const humanWonMatch = winnerSide === humanSide;
    const { score, target } = state.match;
    return (
      <div
        ref={dialogRef}
        className="game-over-panel match-over"
        role="dialog"
        aria-label="Match over"
        data-testid="game-over-panel"
        data-match-over="true"
        data-result-type={result.type}
        data-points={String(result.points)}
        data-winner={result.winner}
        data-match-winner={winnerSide}
      >
        <p className="game-over-headline" data-testid="game-over-headline">
          {humanWonMatch ? 'You won the match!' : 'You lost the match.'}
        </p>
        <p className="game-over-detail" data-testid="game-over-detail">
          Match won by {capitalise(winnerSide)} ({score.white}&ndash;{score.black} final, target{' '}
          {target}).
        </p>
        <button
          type="button"
          onClick={() => dispatch({ type: 'NewGame' })}
          data-testid="new-match-button-panel"
        >
          New Match
        </button>
      </div>
    );
  }

  // Game over, match continues.
  const humanWon = result.winner === humanSide;
  const { score, target } = state.match;
  return (
    <div
      ref={dialogRef}
      className="game-over-panel game-continues"
      role="dialog"
      aria-label="Game over"
      data-testid="game-over-panel"
      data-match-over="false"
      data-result-type={result.type}
      data-points={String(result.points)}
      data-winner={result.winner}
    >
      <p className="game-over-headline" data-testid="game-over-headline">
        {humanWon ? 'You won!' : 'You lost.'}
      </p>
      <p className="game-over-detail" data-testid="game-over-detail">
        {labelForType(result.type)} &mdash; {result.points}{' '}
        {result.points === 1 ? 'point' : 'points'}
      </p>
      <p className="game-over-match-line" data-testid="game-over-match-line">
        Match: White {score.white}, Black {score.black} (target {target}).
      </p>
      <button
        type="button"
        onClick={() => dispatch({ type: 'NewGame' })}
        data-testid="new-game-button-panel"
      >
        Continue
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

/** Capitalise the first letter of a non-empty string. */
function capitalise(s: string): string {
  return s.length === 0 ? s : s[0]!.toUpperCase() + s.slice(1);
}

/** Re-export of the result type for convenience by consumers/tests. */
export type { GameResult };
