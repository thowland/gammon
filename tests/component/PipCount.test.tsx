import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GameProvider } from '../../src/ui/GameProvider';
import { PipCount } from '../../src/ui/PipCount';
import { seededRng } from '../../src/dice/rng';
import { initialGameState } from '../../src/state/game';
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

describe('PipCount', () => {
  it('renders 167-167 from the initial position', () => {
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={initialGameState()}
      >
        <PipCount />
      </GameProvider>
    );
    const w = screen.getByTestId('pip-count-white');
    const b = screen.getByTestId('pip-count-black');
    expect(w.getAttribute('data-value')).toBe('167');
    expect(b.getAttribute('data-value')).toBe('167');
  });

  it('returns null when the setting is hidden', () => {
    const initial = {
      ...initialGameState(),
      settings: { ...initialGameState().settings, pipCountVisible: false },
    };
    render(
      <GameProvider rng={seededRng(1)} storage={new MemoryStorage()} initialState={initial}>
        <PipCount />
      </GameProvider>
    );
    expect(screen.queryByTestId('pip-count')).toBeNull();
  });

  it('reflects bar checkers (+25 pips each)', () => {
    const base = initialGameState();
    const initial = {
      ...base,
      board: { ...base.board, bar: { white: 1, black: 0 } },
    };
    render(
      <GameProvider rng={seededRng(1)} storage={new MemoryStorage()} initialState={initial}>
        <PipCount />
      </GameProvider>
    );
    // Starting white pip (167) plus 25 for the bar checker — but we also
    // implicitly REMOVED a checker from the initial layout. The
    // initialBoard has 15 white checkers; adding 1 to bar without taking
    // it from somewhere yields 16 — fine for this test, the pip count is
    // just whatever the formula computes.
    const w = screen.getByTestId('pip-count-white');
    expect(w.getAttribute('data-value')).toBe('192');
  });
});
