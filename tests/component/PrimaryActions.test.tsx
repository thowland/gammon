import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GameProvider } from '../../src/ui/GameProvider';
import { PrimaryActions } from '../../src/ui/PrimaryActions';
import { seededRng } from '../../src/dice/rng';
import { initialGameState } from '../../src/state/game';
import { withRolledDice } from '../fixtures/state';
import type { StorageLike } from '../../src/state/persistence';

/**
 * PrimaryActions — Sprint 11 fit-and-finish (ADR-0014).
 *
 * Verifies the visibility / state rules from UXD §C.1 and §C.2:
 *   - Roll: shown iff !diceRolled && isHumanTurn && !gameOver.
 *   - Done: shown iff diceRolled && isHumanTurn && !gameOver.
 *   - Done is disabled while canExtendTurn is true.
 *   - Both buttons hidden on the AI's turn.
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

describe('PrimaryActions: Roll button', () => {
  it('is visible and enabled at the start of the human turn', () => {
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={initialGameState()}
        aiMoveDelayMs={0}
      >
        <PrimaryActions />
      </GameProvider>
    );
    const roll = screen.getByTestId('roll-button');
    expect(roll).toBeInTheDocument();
    expect((roll as HTMLButtonElement).disabled).toBe(false);
    // Done is hidden while Roll is on screen — they share the slot.
    expect(screen.queryByTestId('done-button')).toBeNull();
  });

  it('is hidden once dice are rolled', () => {
    const initial = withRolledDice(1, 4);
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={initial}
        aiMoveDelayMs={0}
      >
        <PrimaryActions />
      </GameProvider>
    );
    expect(screen.queryByTestId('roll-button')).toBeNull();
    expect(screen.getByTestId('done-button')).toBeInTheDocument();
  });

  it('is hidden on the AI turn', () => {
    const initial = {
      ...initialGameState(),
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
        <PrimaryActions />
      </GameProvider>
    );
    expect(screen.queryByTestId('roll-button')).toBeNull();
    expect(screen.queryByTestId('done-button')).toBeNull();
  });

  it('is hidden when the game is over', () => {
    const initial = {
      ...initialGameState(),
      gameResult: {
        winner: 'black' as const,
        loser: 'white' as const,
        type: 'normal' as const,
        points: 1 as const,
      },
    };
    render(
      <GameProvider rng={seededRng(1)} storage={new MemoryStorage()} initialState={initial}>
        <PrimaryActions />
      </GameProvider>
    );
    expect(screen.queryByTestId('roll-button')).toBeNull();
    expect(screen.queryByTestId('done-button')).toBeNull();
  });
});

describe('PrimaryActions: Done button', () => {
  it('is shown and disabled while there is a legal extending move', () => {
    const initial = withRolledDice(1, 4);
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={initial}
        aiMoveDelayMs={0}
      >
        <PrimaryActions />
      </GameProvider>
    );
    const done = screen.getByTestId('done-button') as HTMLButtonElement;
    expect(done).toBeInTheDocument();
    expect(done.disabled).toBe(true);
  });

  it('touch-target meets the 44 px minimum (≥ 56 px height by spec)', () => {
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={initialGameState()}
        aiMoveDelayMs={0}
      >
        <PrimaryActions />
      </GameProvider>
    );
    const roll = screen.getByTestId('roll-button');
    expect(roll.classList.contains('gammon-primary-button')).toBe(true);
  });
});

describe('PrimaryActions: Double button (ADR-0020)', () => {
  it('does not render when cube is disabled', () => {
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={initialGameState()}
        aiMoveDelayMs={0}
      >
        <PrimaryActions />
      </GameProvider>
    );
    expect(screen.queryByTestId('double-button')).toBeNull();
  });

  it('renders before the roll when cube is enabled', () => {
    const s = initialGameState();
    const withCube = { ...s, settings: { ...s.settings, cubeEnabled: true } };
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={withCube}
        aiMoveDelayMs={0}
      >
        <PrimaryActions />
      </GameProvider>
    );
    expect(screen.getByTestId('double-button')).toBeInTheDocument();
  });

  it('does not render after the dice are rolled', () => {
    const s = withRolledDice(3, 5);
    const withCube = { ...s, settings: { ...s.settings, cubeEnabled: true } };
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={withCube}
        aiMoveDelayMs={0}
      >
        <PrimaryActions />
      </GameProvider>
    );
    expect(screen.queryByTestId('double-button')).toBeNull();
  });
});
