import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../../src/ui/GameProvider';
import { MoveLogDialog } from '../../src/ui/MoveLogDialog';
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

function renderDialog(open: boolean): { onClose: ReturnType<typeof vi.fn> } {
  const onClose = vi.fn();
  render(
    <GameProvider
      rng={seededRng(1)}
      storage={new MemoryStorage()}
      initialState={initialGameState()}
    >
      <MoveLogDialog open={open} onClose={onClose} />
    </GameProvider>
  );
  return { onClose };
}

describe('MoveLogDialog', () => {
  it('renders nothing when open=false', () => {
    renderDialog(false);
    expect(screen.queryByTestId('move-log-dialog')).toBeNull();
  });

  it('renders the dialog and the inner move log when open=true', () => {
    renderDialog(true);
    expect(screen.getByTestId('move-log-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('move-log')).toBeInTheDocument();
  });

  it('Close button invokes onClose', () => {
    const { onClose } = renderDialog(true);
    fireEvent.click(screen.getByTestId('move-log-dialog-close-button'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Escape closes the dialog', () => {
    const { onClose } = renderDialog(true);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('clicking the backdrop closes the dialog', () => {
    const { onClose } = renderDialog(true);
    fireEvent.click(screen.getByTestId('move-log-dialog-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
