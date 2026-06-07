import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Board } from '../../src/ui/Board';
import { GameProvider } from '../../src/ui/GameProvider';
import type { GameState } from '../../src/state/game';
import { initialBoard } from '../../src/rules/board';
import { checkersAt } from '../fixtures/checkers';

/**
 * Sprint 10 — keyboard navigation tests on the SVG board.
 *
 * Verifies:
 *   1. Every numbered point has a focusable hit area with role="button"
 *      and an accurate aria-label.
 *   2. The hit area has tabIndex=0 (i.e., reachable via Tab from the
 *      document's normal flow).
 *   3. Enter / Space on a focused point selects it.
 *   4. Enter on a focused destination after a source is selected
 *      commits the move.
 *   5. Escape clears the current selection.
 *   6. Arrow keys move focus to the expected neighbour.
 */

function makeState(): GameState {
  return {
    schemaVersion: 8,
    board: initialBoard(),
    sideToMove: 'white',
    dice: { d1: 1, d2: 4 },
    diceRemaining: [1, 4],
    selection: null,
    lastTurnDanced: null,
    gameResult: null,
    turnSnapshots: [{ board: initialBoard(), diceRemaining: [1, 4] }],
    humanSide: 'white',
    aiDifficulty: 'beginner',
    match: {
      target: 7,
      score: { white: 0, black: 0 },
      cubeValue: 1,
      cubeOwner: 'center',
      pendingOffer: null,
      isCrawfordGame: false,
      postCrawford: false,
    },
    settings: {
      pipCountVisible: true,
      moveLogVisible: true,
      soundEnabled: false,
      cubeEnabled: false,
      speedPlayEnabled: false,
      theme: 'traditional',
    },
    stats: {
      beginner: { gamesPlayed: 0, gamesWon: 0, pointsForHuman: 0, pointsForAI: 0 },
      intermediate: { gamesPlayed: 0, gamesWon: 0, pointsForHuman: 0, pointsForAI: 0 },
      expert: { gamesPlayed: 0, gamesWon: 0, pointsForHuman: 0, pointsForAI: 0 },
      'expert-plus': { gamesPlayed: 0, gamesWon: 0, pointsForHuman: 0, pointsForAI: 0 },
    },
    moveLog: [],
    previousDice: null,
    turnMoves: [],
    turnHits: [],
  };
}

function renderBoard(): void {
  render(
    <GameProvider initialState={makeState()} storage={null} aiMoveDelayMs={0}>
      <Board />
    </GameProvider>
  );
}

describe('keyboard navigation — Sprint 10', () => {
  it('every point hit area is focusable with role=button and an aria-label', () => {
    renderBoard();
    for (let i = 1; i <= 24; i++) {
      const hit = screen.getByTestId(`hit-${i}`);
      expect(hit).toHaveAttribute('tabindex', '0');
      expect(hit).toHaveAttribute('role', 'button');
      const label = hit.getAttribute('aria-label');
      expect(label).toMatch(new RegExp(`^Point ${i}:`));
    }
  });

  it('bar and off-tray hit areas are focusable with descriptive aria-labels', () => {
    renderBoard();
    const bar = screen.getByTestId('hit-bar');
    expect(bar).toHaveAttribute('tabindex', '0');
    expect(bar.getAttribute('aria-label')).toMatch(/Bar:/);
    const off = screen.getByTestId('hit-off');
    expect(off).toHaveAttribute('tabindex', '0');
    expect(off.getAttribute('aria-label')).toMatch(/Bear-off tray/);
  });

  it('aria-label reports the correct occupancy for non-empty points', () => {
    renderBoard();
    // Standard starting position: point 24 has 2 white checkers.
    const p24 = screen.getByTestId('hit-24');
    expect(p24.getAttribute('aria-label')).toMatch(/2 white checkers/);
    // Point 6 has 5 white checkers.
    expect(screen.getByTestId('hit-6').getAttribute('aria-label')).toMatch(/5 white checkers/);
    // Point 17 has 3 black checkers.
    expect(screen.getByTestId('hit-17').getAttribute('aria-label')).toMatch(/3 black checkers/);
  });

  it('Enter on a focused point selects it', () => {
    renderBoard();
    const p24 = screen.getByTestId('hit-24');
    fireEvent.keyDown(p24, { key: 'Enter' });
    expect(screen.getByTestId('position-24')).toHaveAttribute('data-selected', 'true');
  });

  it('Space on a focused point also selects it', () => {
    renderBoard();
    const p24 = screen.getByTestId('hit-24');
    fireEvent.keyDown(p24, { key: ' ' });
    expect(screen.getByTestId('position-24')).toHaveAttribute('data-selected', 'true');
  });

  it('Escape on a focused point cancels the selection', () => {
    renderBoard();
    const p24 = screen.getByTestId('hit-24');
    fireEvent.keyDown(p24, { key: 'Enter' });
    expect(screen.getByTestId('position-24')).toHaveAttribute('data-selected', 'true');
    fireEvent.keyDown(p24, { key: 'Escape' });
    expect(screen.getByTestId('position-24')).toHaveAttribute('data-selected', 'false');
  });

  it('Enter on a focused destination commits the move (24 -> 23 with die 1)', () => {
    renderBoard();
    // Select source 24.
    const p24 = screen.getByTestId('hit-24');
    fireEvent.keyDown(p24, { key: 'Enter' });
    expect(screen.getByTestId('position-24')).toHaveAttribute('data-selected', 'true');
    // Press Enter on destination 23 (legal under die 1).
    const p23 = screen.getByTestId('hit-23');
    fireEvent.keyDown(p23, { key: 'Enter' });
    // Point 24 lost a checker; 23 gained one.
    expect(checkersAt(24, 'white')).toHaveLength(1);
    expect(checkersAt(23, 'white')).toHaveLength(1);
  });

  it('ArrowRight from point 24 moves focus to the next point in the row', () => {
    renderBoard();
    const p24 = screen.getByTestId('hit-24');
    p24.focus();
    expect(document.activeElement).toBe(p24);
    // Top row: 13, 14, ..., 24 left-to-right. ArrowRight from 24 (right
    // edge) returns null — focus stays.
    fireEvent.keyDown(p24, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(p24);
    // ArrowLeft from 24 moves to 23.
    fireEvent.keyDown(p24, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(screen.getByTestId('hit-23'));
  });

  it('ArrowDown from a top-row point moves to the mirrored bottom-row point', () => {
    renderBoard();
    const p13 = screen.getByTestId('hit-13');
    p13.focus();
    fireEvent.keyDown(p13, { key: 'ArrowDown' });
    // Top-row col 0 = point 13. Bottom-row col 0 = point 12.
    expect(document.activeElement).toBe(screen.getByTestId('hit-12'));
  });

  it('ArrowRight from point 7 (bottom row, immediately left of bar) moves to the bar', () => {
    renderBoard();
    const p7 = screen.getByTestId('hit-7');
    p7.focus();
    fireEvent.keyDown(p7, { key: 'ArrowRight' });
    expect(document.activeElement?.getAttribute('data-testid')).toBe('hit-bar');
  });
});
