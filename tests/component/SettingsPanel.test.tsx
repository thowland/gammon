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

  it('lists Expert+ option and selecting it dispatches SetAIDifficulty with expert-plus', () => {
    renderPanel(true, () => {});
    const sel = screen.getByTestId('settings-ai-difficulty') as HTMLSelectElement;
    // Expect the option label "Expert+" to be present.
    const labels = Array.from(sel.options).map((o) => o.label);
    expect(labels).toContain('Expert+');
    // Selecting the expert-plus value persists.
    fireEvent.change(sel, { target: { value: 'expert-plus' } });
    expect(sel.value).toBe('expert-plus');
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

  it('Reset Stats button opens the confirmation dialog (does not dispatch directly)', () => {
    renderPanel(true, () => {});
    expect(screen.queryByTestId('reset-stats-dialog')).toBeNull();
    fireEvent.click(screen.getByTestId('settings-reset-stats'));
    expect(screen.getByTestId('reset-stats-dialog')).toBeInTheDocument();
  });

  it('confirming the reset dialog dispatches ResetStats and closes', () => {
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
    fireEvent.click(screen.getByTestId('settings-reset-stats'));
    fireEvent.click(screen.getByTestId('reset-stats-confirm-button'));
    expect(screen.queryByTestId('reset-stats-dialog')).toBeNull();
    expect(screen.getByTestId('settings-stats-intermediate').textContent).toContain('No games yet');
  });

  it('cancelling the reset dialog closes it without dispatching', () => {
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
    fireEvent.click(screen.getByTestId('settings-reset-stats'));
    fireEvent.click(screen.getByTestId('reset-stats-cancel-button'));
    expect(screen.queryByTestId('reset-stats-dialog')).toBeNull();
    expect(screen.getByTestId('settings-stats-intermediate').textContent).toContain('4 games');
  });
});

describe('SettingsPanel: stats display reflects state', () => {
  it('shows non-zero counters and win-rate in the new format', () => {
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
    const text = screen.getByTestId('settings-stats-intermediate').textContent ?? '';
    expect(text).toContain('4 games');
    expect(text).toContain('75% wins');
    expect(text).toContain('6-4 points');
  });

  it('shows "No games yet" when gamesPlayed is zero', () => {
    renderPanel(true, () => {});
    const text = screen.getByTestId('settings-stats-beginner').textContent ?? '';
    expect(text).toContain('No games yet');
    expect(text).not.toContain('% wins');
  });

  it('renders the percent-wins format when gamesPlayed > 0', () => {
    const initial = {
      ...initialGameState(),
      stats: {
        ...initialGameState().stats,
        expert: { gamesPlayed: 3, gamesWon: 1, pointsForHuman: 2, pointsForAI: 5 },
      },
    };
    render(
      <GameProvider rng={seededRng(1)} storage={new MemoryStorage()} initialState={initial}>
        <SettingsPanel open onClose={() => {}} />
      </GameProvider>
    );
    const text = screen.getByTestId('settings-stats-expert').textContent ?? '';
    expect(text).toMatch(/\d+% wins/);
  });
});

describe('SettingsPanel: help text and accessibility wiring', () => {
  it('renders doubling-cube help text and aria-describedby', () => {
    renderPanel(true, () => {});
    const help = screen.getByTestId('settings-cube-enabled-help');
    expect(help).toBeInTheDocument();
    expect(help.id).toBe('cube-enabled-help');
    expect(help.textContent).toMatch(/double the stakes mid-game/i);
    const cb = screen.getByTestId('settings-cube-enabled');
    expect(cb.getAttribute('aria-describedby')).toBe('cube-enabled-help');
  });

  it('renders sound help text and aria-describedby', () => {
    renderPanel(true, () => {});
    const help = screen.getByTestId('settings-sound-help');
    expect(help.id).toBe('sound-help');
    expect(help.textContent).toMatch(/Plays dice rolls/i);
    const cb = screen.getByTestId('settings-sound');
    expect(cb.getAttribute('aria-describedby')).toBe('sound-help');
  });

  it('renames the sound row label to "Sound effects"', () => {
    renderPanel(true, () => {});
    expect(screen.getByText('Sound effects')).toBeInTheDocument();
  });

  it('does NOT render the match-length disabled hint when match is at 0-0', () => {
    renderPanel(true, () => {});
    expect(screen.queryByTestId('settings-match-length-help')).toBeNull();
    const sel = screen.getByTestId('settings-match-length');
    expect(sel.getAttribute('aria-describedby')).toBeNull();
  });

  it('renders the match-length disabled hint when a match is in progress', () => {
    const base = initialGameState();
    const initial = {
      ...base,
      match: { ...base.match, score: { white: 1, black: 0 } },
    };
    render(
      <GameProvider rng={seededRng(1)} storage={new MemoryStorage()} initialState={initial}>
        <SettingsPanel open onClose={() => {}} />
      </GameProvider>
    );
    const help = screen.getByTestId('settings-match-length-help');
    expect(help.id).toBe('match-length-help');
    expect(help.textContent).toMatch(/Match length is locked/i);
    const sel = screen.getByTestId('settings-match-length');
    expect(sel.getAttribute('aria-describedby')).toBe('match-length-help');
    expect((sel as HTMLSelectElement).disabled).toBe(true);
  });

  it('dialog uses aria-labelledby pointing at the settings title h2', () => {
    renderPanel(true, () => {});
    const panel = screen.getByTestId('settings-panel');
    expect(panel.getAttribute('aria-labelledby')).toBe('settings-title');
    expect(panel.getAttribute('aria-label')).toBeNull();
    const h2 = panel.querySelector('#settings-title');
    expect(h2).not.toBeNull();
    expect(h2?.textContent).toBe('Settings');
  });

  it('renders the app version at the bottom of the panel', () => {
    renderPanel(true, () => {});
    const v = screen.getByTestId('settings-version');
    // Sanity-check shape (semver-ish: MAJOR.MINOR.PATCH) without
    // pinning to a specific value — the bump hook updates this on
    // every commit.
    expect(v.textContent).toMatch(/Version \d+\.\d+\.\d+/);
  });
});
