import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../../src/ui/GameProvider';
import { GameOverPanel } from '../../src/ui/GameOverPanel';
import { seededRng } from '../../src/dice/rng';
import { initialGameState } from '../../src/state/game';
import type { GameResult } from '../../src/rules/win';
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

function renderWith(gameResult: GameResult | null): void {
  const initial = { ...initialGameState(), gameResult };
  render(
    <GameProvider rng={seededRng(0)} storage={new MemoryStorage()} initialState={initial}>
      <GameOverPanel />
    </GameProvider>
  );
}

describe('GameOverPanel: visibility', () => {
  it('renders nothing when gameResult is null', () => {
    renderWith(null);
    expect(screen.queryByTestId('game-over-panel')).toBeNull();
  });

  it('renders the panel when gameResult is set', () => {
    renderWith({ winner: 'white', loser: 'black', type: 'normal', points: 1 });
    expect(screen.getByTestId('game-over-panel')).toBeInTheDocument();
  });
});

describe('GameOverPanel: human (white) outcome wording', () => {
  it('shows "You won!" when white wins (human plays white per ADR-0006)', () => {
    renderWith({ winner: 'white', loser: 'black', type: 'normal', points: 1 });
    expect(screen.getByTestId('game-over-headline').textContent).toMatch(/You won/);
  });

  it('shows "You lost." when black wins', () => {
    renderWith({ winner: 'black', loser: 'white', type: 'gammon', points: 2 });
    expect(screen.getByTestId('game-over-headline').textContent).toMatch(/You lost/);
  });
});

describe('GameOverPanel: detail line', () => {
  it('renders Normal — 1 point', () => {
    renderWith({ winner: 'white', loser: 'black', type: 'normal', points: 1 });
    expect(screen.getByTestId('game-over-detail').textContent).toMatch(/Normal.*1 point/);
  });

  it('renders Gammon — 2 points', () => {
    renderWith({ winner: 'white', loser: 'black', type: 'gammon', points: 2 });
    expect(screen.getByTestId('game-over-detail').textContent).toMatch(/Gammon.*2 points/);
  });

  it('renders Backgammon — 3 points', () => {
    renderWith({ winner: 'white', loser: 'black', type: 'backgammon', points: 3 });
    expect(screen.getByTestId('game-over-detail').textContent).toMatch(/Backgammon.*3 points/);
  });

  it('exposes the result type and points as data attributes for tests', () => {
    renderWith({ winner: 'white', loser: 'black', type: 'gammon', points: 2 });
    const panel = screen.getByTestId('game-over-panel');
    expect(panel.getAttribute('data-result-type')).toBe('gammon');
    expect(panel.getAttribute('data-points')).toBe('2');
    expect(panel.getAttribute('data-winner')).toBe('white');
  });
});

describe('GameOverPanel: New Game button', () => {
  it('clicking the New Game button hides the panel', () => {
    renderWith({ winner: 'white', loser: 'black', type: 'normal', points: 1 });
    const button = screen.getByTestId('new-game-button-panel');
    fireEvent.click(button);
    expect(screen.queryByTestId('game-over-panel')).toBeNull();
  });
});
