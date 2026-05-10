import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GameProvider } from '../../src/ui/GameProvider';
import { MoveLog } from '../../src/ui/MoveLog';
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

describe('MoveLog', () => {
  it('renders an empty placeholder when there are no entries', () => {
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={initialGameState()}
      >
        <MoveLog />
      </GameProvider>
    );
    expect(screen.getByTestId('move-log-empty')).toBeInTheDocument();
  });

  it('renders one li per entry, in order', () => {
    const initial = {
      ...initialGameState(),
      moveLog: ['8/5 6/5', '24/22 13/11', '6/Off 5/Off'],
    };
    render(
      <GameProvider rng={seededRng(1)} storage={new MemoryStorage()} initialState={initial}>
        <MoveLog />
      </GameProvider>
    );
    expect(screen.getByTestId('move-log-entry-0').textContent).toContain('8/5 6/5');
    expect(screen.getByTestId('move-log-entry-1').textContent).toContain('24/22 13/11');
    expect(screen.getByTestId('move-log-entry-2').textContent).toContain('6/Off 5/Off');
    // Newest at the bottom: index 0 is the oldest.
    expect(screen.getByTestId('move-log-entry-0').getAttribute('data-index')).toBe('0');
  });

  it('returns null when the setting is hidden', () => {
    const initial = {
      ...initialGameState(),
      settings: { ...initialGameState().settings, moveLogVisible: false },
      moveLog: ['8/5'],
    };
    render(
      <GameProvider rng={seededRng(1)} storage={new MemoryStorage()} initialState={initial}>
        <MoveLog />
      </GameProvider>
    );
    expect(screen.queryByTestId('move-log')).toBeNull();
  });
});
