import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GameProvider } from '../../src/ui/GameProvider';
import { Board } from '../../src/ui/Board';
import { seededRng } from '../../src/dice/rng';
import { initialGameState } from '../../src/state/game';
import { distinctLegalEndPositions } from '../../src/rules/turnPlay';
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

describe('ShowMovesOverlay', () => {
  it('does not render when dice are null', () => {
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={initialGameState()}
      >
        <Board showMoves />
      </GameProvider>
    );
    expect(screen.queryByTestId('show-moves-overlay')).toBeNull();
  });

  it('renders one set of arrows per distinct legal end position when dice are rolled', () => {
    // Use the starting position with dice (1, 4) — a known fixture
    // with several distinct legal end positions.
    const initial = withRolledDice(1, 4);
    const expectedCount = distinctLegalEndPositions(initial.board, 'white', {
      d1: 1,
      d2: 4,
    }).length;
    expect(expectedCount).toBeGreaterThan(0);
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={initial}
        aiMoveDelayMs={0}
      >
        <Board showMoves />
      </GameProvider>
    );
    const overlay = screen.getByTestId('show-moves-overlay');
    expect(overlay.getAttribute('data-distinct-count')).toBe(String(expectedCount));
    // One <g> per candidate.
    for (let i = 0; i < expectedCount; i++) {
      expect(screen.getByTestId(`show-moves-candidate-${i}`)).toBeInTheDocument();
    }
  });

  it('does not render when showMoves is false', () => {
    const initial = withRolledDice(1, 4);
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={initial}
        aiMoveDelayMs={0}
      >
        <Board showMoves={false} />
      </GameProvider>
    );
    expect(screen.queryByTestId('show-moves-overlay')).toBeNull();
  });

  it("does not render when it isn't the human's turn", () => {
    const initial = {
      ...withRolledDice(1, 4),
      sideToMove: 'black' as const,
      humanSide: 'white' as const,
    };
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={initial}
        aiMoveDelayMs={0}
      >
        <Board showMoves />
      </GameProvider>
    );
    expect(screen.queryByTestId('show-moves-overlay')).toBeNull();
  });
});
