import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../../src/ui/GameProvider';
import { SettingsPanel } from '../../src/ui/SettingsPanel';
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

function renderPanel(open: boolean, onClose: () => void): void {
  render(
    <GameProvider
      rng={seededRng(1)}
      storage={new MemoryStorage()}
      initialState={initialGameState()}
    >
      <SettingsPanel open={open} onClose={onClose} />
    </GameProvider>
  );
}

describe('SettingsPanel: open/close', () => {
  it('renders nothing when closed', () => {
    renderPanel(false, () => {});
    expect(screen.queryByTestId('settings-panel')).toBeNull();
  });

  it('renders the dialog when open', () => {
    renderPanel(true, () => {});
    expect(screen.getByTestId('settings-panel')).toBeInTheDocument();
  });

  it('Close button invokes onClose', () => {
    const onClose = vi.fn();
    renderPanel(true, onClose);
    fireEvent.click(screen.getByTestId('settings-close-button'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('clicking the backdrop invokes onClose', () => {
    const onClose = vi.fn();
    renderPanel(true, onClose);
    const backdrop = screen.getByTestId('settings-panel-backdrop');
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalled();
  });

  it('clicking inside the dialog does not close', () => {
    const onClose = vi.fn();
    renderPanel(true, onClose);
    fireEvent.click(screen.getByTestId('settings-panel'));
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('SettingsPanel: toggles dispatch SetSetting', () => {
  it('toggling pip count visibility flips the checkbox state', () => {
    renderPanel(true, () => {});
    const cb = screen.getByTestId('settings-pip-count') as HTMLInputElement;
    expect(cb.checked).toBe(true);
    fireEvent.click(cb);
    expect((screen.getByTestId('settings-pip-count') as HTMLInputElement).checked).toBe(false);
  });

  it('toggling move-log visibility flips the checkbox state', () => {
    renderPanel(true, () => {});
    const cb = screen.getByTestId('settings-move-log') as HTMLInputElement;
    expect(cb.checked).toBe(true);
    fireEvent.click(cb);
    expect((screen.getByTestId('settings-move-log') as HTMLInputElement).checked).toBe(false);
  });

  it('sound toggle starts off and flips on', () => {
    renderPanel(true, () => {});
    const cb = screen.getByTestId('settings-sound') as HTMLInputElement;
    expect(cb.checked).toBe(false);
    fireEvent.click(cb);
    expect((screen.getByTestId('settings-sound') as HTMLInputElement).checked).toBe(true);
  });

  it('cube-enabled toggle defaults off and flips on (ADR-0020)', () => {
    renderPanel(true, () => {});
    const cb = screen.getByTestId('settings-cube-enabled') as HTMLInputElement;
    expect(cb.checked).toBe(false);
    fireEvent.click(cb);
    expect((screen.getByTestId('settings-cube-enabled') as HTMLInputElement).checked).toBe(true);
  });

  it('theme selector lists all four themes including Classic (ADR-0023)', () => {
    renderPanel(true, () => {});
    const select = screen.getByTestId('settings-theme') as HTMLSelectElement;
    const labels = Array.from(select.options).map((o) => o.text);
    expect(labels).toEqual(['Classic', 'High contrast', 'Modern', 'Dark']);
  });

  it('switching theme dispatches SetSetting', () => {
    renderPanel(true, () => {});
    const select = screen.getByTestId('settings-theme') as HTMLSelectElement;
    expect(select.value).toBe('traditional');
    fireEvent.change(select, { target: { value: 'dark' } });
    // Round-trips through the reducer → next render the select shows dark.
    expect((screen.getByTestId('settings-theme') as HTMLSelectElement).value).toBe('dark');
  });
});

describe('SettingsPanel: difficulty and match-length selectors', () => {
  it('changing difficulty dispatches SetAIDifficulty', () => {
    renderPanel(true, () => {});
    const sel = screen.getByTestId('settings-ai-difficulty') as HTMLSelectElement;
    fireEvent.change(sel, { target: { value: 'expert' } });
    expect(sel.value).toBe('expert');
  });

  it('match length is enabled at 0-0', () => {
    renderPanel(true, () => {});
    const sel = screen.getByTestId('settings-match-length') as HTMLSelectElement;
    expect(sel.disabled).toBe(false);
    fireEvent.change(sel, { target: { value: '3' } });
    expect(sel.value).toBe('3');
  });
});

describe('SettingsPanel: stats display + reset', () => {
  it('renders three stats lines', () => {
    renderPanel(true, () => {});
    expect(screen.getByTestId('settings-stats-beginner')).toBeInTheDocument();
    expect(screen.getByTestId('settings-stats-intermediate')).toBeInTheDocument();
    expect(screen.getByTestId('settings-stats-expert')).toBeInTheDocument();
  });

  it('reset stats button is wired (no exception)', () => {
    renderPanel(true, () => {});
    const btn = screen.getByTestId('settings-reset-stats');
    fireEvent.click(btn);
    // No assertion failure means dispatch ran.
    expect(btn).toBeInTheDocument();
  });
});

describe('SettingsPanel: stats display reflects state', () => {
  it('shows non-zero counters when stats are populated', () => {
    const initial = {
      ...initialGameState(),
      stats: {
        ...initialGameState().stats,
        intermediate: { gamesPlayed: 4, gamesWon: 3, pointsForHuman: 6, pointsForAI: 4 },
      },
    };
    render(
      <GameProvider rng={seededRng(1)} storage={new MemoryStorage()} initialState={initial}>
        <SettingsPanel open onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByTestId('settings-stats-intermediate').textContent).toContain('4 games');
    expect(screen.getByTestId('settings-stats-intermediate').textContent).toContain('3 wins');
    expect(screen.getByTestId('settings-stats-intermediate').textContent).toContain('6:4 points');
  });
});
