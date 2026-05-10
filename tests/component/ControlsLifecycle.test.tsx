/**
 * Sprint 6 — Controls lifecycle component tests.
 *
 * Cover:
 *   - Done button is disabled until all dice are used.
 *   - Undo button restores the prior board state.
 *   - Reset turn restores the start-of-turn state.
 *   - Board ignores pointer events on the AI's turn.
 *   - The AI driver fires when sideToMove === black (not human-side).
 */

import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { GameProvider } from '../../src/ui/GameProvider';
import { Board } from '../../src/ui/Board';
import { Controls } from '../../src/ui/Controls';
import { seededRng } from '../../src/dice/rng';
import { initialGameState } from '../../src/state/game';
import { withRolledDice } from '../fixtures/state';
import type { StorageLike } from '../../src/state/persistence';

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

function renderHumanTurn(d1: 1 | 2 | 3 | 4 | 5 | 6, d2: 1 | 2 | 3 | 4 | 5 | 6, seed = 1): void {
  const initial = withRolledDice(d1, d2);
  render(
    <GameProvider
      rng={seededRng(seed)}
      storage={new MemoryStorage()}
      initialState={initial}
      aiMoveDelayMs={0}
    >
      <Controls />
      <Board />
    </GameProvider>
  );
}

describe('Controls: Done button', () => {
  it('is disabled when no dice have been rolled', () => {
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={initialGameState()}
        aiMoveDelayMs={0}
      >
        <Controls />
      </GameProvider>
    );
    const done = screen.getByTestId('done-button') as HTMLButtonElement;
    expect(done.disabled).toBe(true);
  });

  it('is disabled when dice are rolled but legal moves remain', () => {
    renderHumanTurn(1, 4);
    const done = screen.getByTestId('done-button') as HTMLButtonElement;
    expect(done.disabled).toBe(true);
  });
});

describe('Controls: Undo and Reset Turn', () => {
  it('Undo restores the prior board state', () => {
    renderHumanTurn(1, 4);
    // Move 24 -> 23.
    const source = screen.getByTestId('hit-24');
    const dest = screen.getByTestId('hit-23');
    fireEvent.pointerDown(source, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(source, { pointerId: 1, button: 0 });
    fireEvent.pointerDown(dest, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(dest, { pointerId: 1, button: 0 });
    expect(within(screen.getByTestId('position-23')).getAllByTestId('checker-white').length).toBe(
      1
    );
    expect(within(screen.getByTestId('position-24')).getAllByTestId('checker-white').length).toBe(
      1
    );
    // Undo.
    const undo = screen.getByTestId('undo-button') as HTMLButtonElement;
    expect(undo.disabled).toBe(false);
    fireEvent.click(undo);
    // Point 24 has 2 again; point 23 is empty.
    expect(within(screen.getByTestId('position-24')).getAllByTestId('checker-white').length).toBe(
      2
    );
    expect(within(screen.getByTestId('position-23')).queryAllByTestId('checker-white').length).toBe(
      0
    );
  });

  it('Undo button is disabled when no in-turn move has been made', () => {
    renderHumanTurn(1, 4);
    const undo = screen.getByTestId('undo-button') as HTMLButtonElement;
    expect(undo.disabled).toBe(true);
  });

  it('Reset turn restores the start-of-turn state', () => {
    // Dice (1, 2): 24 -> 23 (die 1), then 23 -> 21 (die 2). Point 21
    // is empty in the starting position so the second move is legal.
    renderHumanTurn(1, 2);
    const c24 = screen.getByTestId('hit-24');
    const c23 = screen.getByTestId('hit-23');
    const c21 = screen.getByTestId('hit-21');
    fireEvent.pointerDown(c24, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(c24, { pointerId: 1, button: 0 });
    fireEvent.pointerDown(c23, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(c23, { pointerId: 1, button: 0 });
    expect(within(screen.getByTestId('position-23')).getAllByTestId('checker-white').length).toBe(
      1
    );
    // Now move 23 -> 21 (die 2). Selection is null after the first
    // commit; pointerDown on c23 selects it; pointerDown on c21 commits.
    fireEvent.pointerDown(c23, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(c23, { pointerId: 1, button: 0 });
    fireEvent.pointerDown(c21, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(c21, { pointerId: 1, button: 0 });
    expect(within(screen.getByTestId('position-21')).getAllByTestId('checker-white').length).toBe(
      1
    );
    // Reset turn.
    fireEvent.click(screen.getByTestId('reset-turn-button'));
    expect(within(screen.getByTestId('position-24')).getAllByTestId('checker-white').length).toBe(
      2
    );
    expect(within(screen.getByTestId('position-23')).queryAllByTestId('checker-white').length).toBe(
      0
    );
    expect(within(screen.getByTestId('position-21')).queryAllByTestId('checker-white').length).toBe(
      0
    );
  });
});

describe('Board: pointer events ignored on AI turn', () => {
  it('clicking a black checker on the human-white turn does nothing', () => {
    renderHumanTurn(1, 4);
    // White is to move. Tap a black checker (point 1) — should not select.
    const blackSource = screen.getByTestId('hit-1');
    fireEvent.pointerDown(blackSource, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(blackSource, { pointerId: 1, button: 0 });
    expect(screen.getByTestId('position-1').getAttribute('data-selected')).toBe('false');
  });

  it('with humanSide=black, white pointer input is ignored', () => {
    // Force the human to play black, AI to play white. Side-to-move
    // is white (initial), so this is the AI's turn. Pointer input
    // on the white source point 24 must be ignored.
    const initial = {
      ...initialGameState(),
      humanSide: 'black' as const,
    };
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={initial}
        aiMoveDelayMs={0}
      >
        <Controls />
        <Board />
      </GameProvider>
    );
    const source = screen.getByTestId('hit-24');
    fireEvent.pointerDown(source, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(source, { pointerId: 1, button: 0 });
    expect(screen.getByTestId('position-24').getAttribute('data-selected')).toBe('false');
  });
});

describe('AI driver: rolls dice on its turn', () => {
  it('AI fires RollDice when sideToMove !== humanSide', async () => {
    // Set the AI to play white (sideToMove starts white) so the AI
    // should immediately roll. We don't preload dice — the effect's
    // first action is to dispatch RollDice.
    const initial = {
      ...initialGameState(),
      humanSide: 'black' as const,
    };
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={initial}
        aiMoveDelayMs={0}
      >
        <Controls />
        <Board />
      </GameProvider>
    );
    // Wait for the effect to apply: the dice display picks up a value.
    await waitFor(() => {
      const die1 = screen.getByTestId('die-1').getAttribute('data-die-value');
      // Either dice were set (numeric) OR we danced (turn flipped to
      // black, dice still empty). For the standard starting position
      // dance is impossible, so we expect numeric.
      expect(die1).toMatch(/^[1-6]$/);
    });
  });

  it('AI plays a full turn and hands control back to the human', async () => {
    // Pre-set: humanSide = white, sideToMove = black. The AI (black)
    // has not yet rolled. The driver should: roll dice, choose a
    // play via the strategy, dispatch each MoveChecker, then EndTurn
    // — at which point sideToMove flips back to white.
    const initial = {
      ...initialGameState(),
      sideToMove: 'black' as const,
      aiDifficulty: 'beginner' as const,
    };
    render(
      <GameProvider
        rng={seededRng(7)}
        storage={new MemoryStorage()}
        initialState={initial}
        aiMoveDelayMs={0}
      >
        <Controls />
        <Board />
      </GameProvider>
    );
    // Wait until the AI has finished its turn (sideToMove === white).
    // ADR-0014: TurnIndicator's text is "Your turn"; the raw side
    // identifier lives on `data-side`.
    await waitFor(
      () => {
        expect(screen.getByTestId('side-to-move').getAttribute('data-side')).toBe('white');
      },
      { timeout: 2000 }
    );
  });
});
