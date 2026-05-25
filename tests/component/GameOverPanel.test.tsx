import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../../src/ui/GameProvider';
import { GameOverPanel } from '../../src/ui/GameOverPanel';
import { seededRng } from '../../src/dice/rng';
import { initialGameState, type GameState } from '../../src/state/game';
import type { GameResult } from '../../src/rules/win';
import type { MatchState } from '../../src/rules/match';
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

function renderWith(gameResult: GameResult | null, overrides: Partial<GameState> = {}): void {
  const initial: GameState = { ...initialGameState(), gameResult, ...overrides };
  render(
    <GameProvider rng={seededRng(0)} storage={new MemoryStorage()} initialState={initial}>
      <GameOverPanel />
    </GameProvider>
  );
}

function match(target: number, white: number, black: number): MatchState {
  return {
    target,
    score: { white, black },
    cubeValue: 1,
    cubeOwner: 'center',
    pendingOffer: null,
    isCrawfordGame: false,
    postCrawford: false,
  };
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

describe('GameOverPanel: Sprint 7 — game-over (match continues)', () => {
  it('renders the "match continues" flavour with a Continue button', () => {
    renderWith({ winner: 'white', loser: 'black', type: 'normal', points: 1 });
    const panel = screen.getByTestId('game-over-panel');
    expect(panel.getAttribute('data-match-over')).toBe('false');
    expect(screen.getByTestId('new-game-button-panel').textContent).toMatch(/Continue/);
    // Match line shows the running score and target.
    const line = screen.getByTestId('game-over-match-line');
    expect(line.textContent).toMatch(/White 0/);
    expect(line.textContent).toMatch(/Black 0/);
    expect(line.textContent).toMatch(/target 7/);
  });

  it('reflects updated match.score in the match line', () => {
    renderWith(
      { winner: 'white', loser: 'black', type: 'gammon', points: 2 },
      {
        match: match(7, 3, 5),
      }
    );
    const line = screen.getByTestId('game-over-match-line');
    expect(line.textContent).toMatch(/White 3/);
    expect(line.textContent).toMatch(/Black 5/);
    expect(line.textContent).toMatch(/target 7/);
  });
});

describe('GameOverPanel: Sprint 7 — match over', () => {
  it('renders the match-over flavour when the match.score reaches target', () => {
    // White 7, target 7 — match is over.
    renderWith(
      { winner: 'white', loser: 'black', type: 'normal', points: 1 },
      {
        match: match(7, 7, 4),
      }
    );
    const panel = screen.getByTestId('game-over-panel');
    expect(panel.getAttribute('data-match-over')).toBe('true');
    expect(panel.getAttribute('data-match-winner')).toBe('white');
    expect(screen.getByTestId('game-over-headline').textContent).toMatch(/You won the match/);
    expect(screen.getByTestId('game-over-detail').textContent).toMatch(/White/);
    // CTA is now "New Match".
    expect(screen.getByTestId('new-match-button-panel').textContent).toMatch(/New Match/);
  });

  it('renders "You lost the match" when the AI (black) wins the match', () => {
    renderWith(
      { winner: 'black', loser: 'white', type: 'gammon', points: 2 },
      {
        match: match(7, 5, 7),
      }
    );
    const panel = screen.getByTestId('game-over-panel');
    expect(panel.getAttribute('data-match-over')).toBe('true');
    expect(panel.getAttribute('data-match-winner')).toBe('black');
    expect(screen.getByTestId('game-over-headline').textContent).toMatch(/You lost the match/);
  });

  it('clicking New Match resets and hides the panel', () => {
    renderWith(
      { winner: 'white', loser: 'black', type: 'normal', points: 1 },
      {
        match: match(1, 1, 0),
      }
    );
    const button = screen.getByTestId('new-match-button-panel');
    fireEvent.click(button);
    expect(screen.queryByTestId('game-over-panel')).toBeNull();
  });

  it('a 1-point match ends after a single normal win', () => {
    // target=1, white score 1 -> match is over.
    renderWith(
      { winner: 'white', loser: 'black', type: 'normal', points: 1 },
      {
        match: match(1, 1, 0),
      }
    );
    const panel = screen.getByTestId('game-over-panel');
    expect(panel.getAttribute('data-match-over')).toBe('true');
  });

  it('a target=1 match ends on overshoot (gammon = 2)', () => {
    // gammon scoring overflowed past target=1.
    renderWith(
      { winner: 'black', loser: 'white', type: 'gammon', points: 2 },
      {
        match: match(1, 0, 2),
      }
    );
    const panel = screen.getByTestId('game-over-panel');
    expect(panel.getAttribute('data-match-over')).toBe('true');
    expect(panel.getAttribute('data-match-winner')).toBe('black');
  });
});
