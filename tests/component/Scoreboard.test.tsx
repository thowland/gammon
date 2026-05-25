import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GameProvider } from '../../src/ui/GameProvider';
import { Scoreboard } from '../../src/ui/Scoreboard';
import { seededRng } from '../../src/dice/rng';
import { initialGameState, type GameState } from '../../src/state/game';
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

function renderWith(overrides: Partial<GameState> = {}): void {
  const initial: GameState = { ...initialGameState(), ...overrides };
  render(
    <GameProvider rng={seededRng(0)} storage={new MemoryStorage()} initialState={initial}>
      <Scoreboard />
    </GameProvider>
  );
}

describe('Scoreboard', () => {
  it('renders the default match (target 7, 0-0) on a fresh game', () => {
    renderWith();
    const board = screen.getByTestId('scoreboard');
    expect(board).toBeInTheDocument();
    expect(board.getAttribute('data-target')).toBe('7');
    expect(screen.getByTestId('scoreboard-target').textContent).toMatch(/Match to 7/);
    expect(screen.getByTestId('scoreboard-white').getAttribute('data-score')).toBe('0');
    expect(screen.getByTestId('scoreboard-black').getAttribute('data-score')).toBe('0');
  });

  it('reflects an updated match score', () => {
    renderWith({
      match: {
        target: 7,
        score: { white: 3, black: 5 },
        cubeValue: 1,
        cubeOwner: 'center',
        pendingOffer: null,
        isCrawfordGame: false,
        postCrawford: false,
      },
    });
    expect(screen.getByTestId('scoreboard-white').getAttribute('data-score')).toBe('3');
    expect(screen.getByTestId('scoreboard-white').textContent).toMatch(/White: 3/);
    expect(screen.getByTestId('scoreboard-black').getAttribute('data-score')).toBe('5');
    expect(screen.getByTestId('scoreboard-black').textContent).toMatch(/Black: 5/);
  });

  it('reflects a non-default match target', () => {
    renderWith({
      match: {
        target: 11,
        score: { white: 0, black: 0 },
        cubeValue: 1,
        cubeOwner: 'center',
        pendingOffer: null,
        isCrawfordGame: false,
        postCrawford: false,
      },
    });
    expect(screen.getByTestId('scoreboard').getAttribute('data-target')).toBe('11');
    expect(screen.getByTestId('scoreboard-target').textContent).toMatch(/Match to 11/);
  });
});
