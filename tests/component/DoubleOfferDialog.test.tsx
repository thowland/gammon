import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../../src/ui/GameProvider';
import { DoubleOfferDialog } from '../../src/ui/DoubleOfferDialog';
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

function withAiOffer() {
  const s = initialGameState();
  return {
    ...s,
    settings: { ...s.settings, cubeEnabled: true },
    match: {
      ...s.match,
      pendingOffer: { offeredBy: 'black' as const, proposedValue: 2 as const },
    },
  };
}

describe('DoubleOfferDialog (ADR-0020)', () => {
  it('does not render when no offer is pending', () => {
    render(
      <GameProvider
        rng={seededRng(0)}
        storage={new MemoryStorage()}
        initialState={initialGameState()}
        aiMoveDelayMs={0}
      >
        <DoubleOfferDialog />
      </GameProvider>
    );
    expect(screen.queryByTestId('double-offer-dialog')).toBeNull();
  });

  it('renders Take/Drop buttons when the AI has offered the human', () => {
    render(
      <GameProvider
        rng={seededRng(0)}
        storage={new MemoryStorage()}
        initialState={withAiOffer()}
        aiMoveDelayMs={0}
      >
        <DoubleOfferDialog />
      </GameProvider>
    );
    expect(screen.getByTestId('double-offer-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('double-take-button')).toBeInTheDocument();
    expect(screen.getByTestId('double-drop-button')).toBeInTheDocument();
  });

  it('Take dispatches AcceptDouble and closes the dialog', () => {
    render(
      <GameProvider
        rng={seededRng(0)}
        storage={new MemoryStorage()}
        initialState={withAiOffer()}
        aiMoveDelayMs={0}
      >
        <DoubleOfferDialog />
      </GameProvider>
    );
    fireEvent.click(screen.getByTestId('double-take-button'));
    expect(screen.queryByTestId('double-offer-dialog')).toBeNull();
  });

  it('Drop dispatches DropDouble and closes the dialog', () => {
    render(
      <GameProvider
        rng={seededRng(0)}
        storage={new MemoryStorage()}
        initialState={withAiOffer()}
        aiMoveDelayMs={0}
      >
        <DoubleOfferDialog />
      </GameProvider>
    );
    fireEvent.click(screen.getByTestId('double-drop-button'));
    expect(screen.queryByTestId('double-offer-dialog')).toBeNull();
  });
});
