import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GameProvider } from '../../src/ui/GameProvider';
import { Controls } from '../../src/ui/Controls';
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

describe('Controls: dance notice', () => {
  it('renders no danced-notice when lastTurnDanced is null', () => {
    const initial = { ...initialGameState(), lastTurnDanced: null };
    render(
      <GameProvider rng={seededRng(1)} storage={new MemoryStorage()} initialState={initial}>
        <Controls />
      </GameProvider>
    );
    expect(screen.queryByTestId('danced-notice')).toBeNull();
  });

  it('renders the danced-notice with the correct side when lastTurnDanced is set (white)', () => {
    const initial = { ...initialGameState(), lastTurnDanced: 'white' as const };
    render(
      <GameProvider rng={seededRng(1)} storage={new MemoryStorage()} initialState={initial}>
        <Controls />
      </GameProvider>
    );
    const notice = screen.getByTestId('danced-notice');
    expect(notice).toBeInTheDocument();
    expect(notice.getAttribute('data-danced-side')).toBe('white');
    expect(notice.textContent).toMatch(/White danced/);
  });

  it('renders the danced-notice with the correct side when lastTurnDanced is set (black)', () => {
    const initial = { ...initialGameState(), lastTurnDanced: 'black' as const };
    render(
      <GameProvider rng={seededRng(1)} storage={new MemoryStorage()} initialState={initial}>
        <Controls />
      </GameProvider>
    );
    const notice = screen.getByTestId('danced-notice');
    expect(notice.getAttribute('data-danced-side')).toBe('black');
    expect(notice.textContent).toMatch(/Black danced/);
  });
});
