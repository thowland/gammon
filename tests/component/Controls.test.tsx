import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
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

describe('Controls: Sprint 7 — match-length selector', () => {
  it('renders a select with the default target selected', () => {
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={initialGameState()}
      >
        <Controls />
      </GameProvider>
    );
    const select = screen.getByTestId('match-length-select') as HTMLSelectElement;
    expect(select).toBeInTheDocument();
    expect(select.value).toBe('7');
    // Disabled is false because the match is fresh.
    expect(select.disabled).toBe(false);
  });

  it('changing the value dispatches SetMatchTarget; the select reflects the new value', () => {
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={initialGameState()}
      >
        <Controls />
      </GameProvider>
    );
    const select = screen.getByTestId('match-length-select') as HTMLSelectElement;
    fireEvent.change(select, { target: { value: '3' } });
    expect(select.value).toBe('3');
  });

  it('is disabled when the match score is non-zero', () => {
    const initial = {
      ...initialGameState(),
      match: {
        target: 7,
        score: { white: 1, black: 0 },
        cubeValue: 1 as const,
        cubeOwner: 'center' as const,
        pendingOffer: null,
        isCrawfordGame: false,
        postCrawford: false,
      },
    };
    render(
      <GameProvider rng={seededRng(1)} storage={new MemoryStorage()} initialState={initial}>
        <Controls />
      </GameProvider>
    );
    const select = screen.getByTestId('match-length-select') as HTMLSelectElement;
    expect(select.disabled).toBe(true);
  });
});
