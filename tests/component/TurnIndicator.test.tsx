import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GameProvider } from '../../src/ui/GameProvider';
import { TurnIndicator } from '../../src/ui/TurnIndicator';
import { seededRng } from '../../src/dice/rng';
import { initialGameState } from '../../src/state/game';
import type { StorageLike } from '../../src/state/persistence';

/**
 * TurnIndicator — Sprint 11 fit-and-finish (ADR-0014).
 *
 * Verifies UXD §E.1 wording:
 *   - human turn   → "Your turn"
 *   - AI turn      → "Computer's turn"
 *   - game over    → "Game over"
 *
 * Plus the danced-notice and the data-turn attribute (drives the
 * background tint via CSS).
 */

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

function renderWith(state: ReturnType<typeof initialGameState>): void {
  render(
    <GameProvider
      rng={seededRng(1)}
      storage={new MemoryStorage()}
      initialState={state}
      aiMoveDelayMs={0}
    >
      <TurnIndicator />
    </GameProvider>
  );
}

describe('TurnIndicator: wording', () => {
  it('says "Your turn" when it is the human turn', () => {
    renderWith(initialGameState());
    expect(screen.getByTestId('side-to-move').textContent).toContain('Your turn');
    expect(screen.getByTestId('turn-indicator').getAttribute('data-turn')).toBe('human');
  });

  it('says "Computer\'s turn" when it is the AI\'s turn', () => {
    const state = {
      ...initialGameState(),
      sideToMove: 'black' as const,
      humanSide: 'white' as const,
    };
    renderWith(state);
    expect(screen.getByTestId('side-to-move').textContent).toContain("Computer's turn");
    expect(screen.getByTestId('turn-indicator').getAttribute('data-turn')).toBe('ai');
  });

  it('says "Game over" when the game has finished', () => {
    const state = {
      ...initialGameState(),
      gameResult: {
        winner: 'white' as const,
        loser: 'black' as const,
        type: 'normal' as const,
        points: 1 as const,
      },
    };
    renderWith(state);
    expect(screen.getByTestId('side-to-move').textContent).toContain('Game over');
    expect(screen.getByTestId('turn-indicator').getAttribute('data-turn')).toBe('over');
  });

  it('does NOT render an "AI thinking" sub-text (UXD §E.2 / resolved Q2)', () => {
    const state = {
      ...initialGameState(),
      sideToMove: 'black' as const,
      humanSide: 'white' as const,
    };
    renderWith(state);
    const indicator = screen.getByTestId('turn-indicator');
    expect(indicator.textContent ?? '').not.toContain('thinking');
    expect(indicator.textContent ?? '').not.toContain('AI thinking');
  });
});

describe('TurnIndicator: data-side and data-turn attributes drive styling', () => {
  it('exposes the raw side identifier on data-side', () => {
    const state = { ...initialGameState(), sideToMove: 'black' as const };
    renderWith(state);
    expect(screen.getByTestId('side-to-move').getAttribute('data-side')).toBe('black');
  });
});

describe('TurnIndicator: danced notice', () => {
  it('appends a danced line when state.lastTurnDanced is set', () => {
    const state = { ...initialGameState(), lastTurnDanced: 'black' as const };
    renderWith(state);
    const notice = screen.getByTestId('danced-notice');
    expect(notice).toBeInTheDocument();
    expect(notice.getAttribute('data-danced-side')).toBe('black');
    expect(notice.textContent).toMatch(/Black danced/);
  });

  it('does not render the danced line when no dance happened', () => {
    renderWith(initialGameState());
    expect(screen.queryByTestId('danced-notice')).toBeNull();
  });
});
