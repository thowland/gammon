import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../../src/ui/GameProvider';
import { HamburgerMenu } from '../../src/ui/HamburgerMenu';
import { seededRng } from '../../src/dice/rng';
import { initialGameState } from '../../src/state/game';
import { withRolledDice } from '../fixtures/state';
import type { StorageLike } from '../../src/state/persistence';

/**
 * HamburgerMenu — Sprint 11 fit-and-finish (ADR-0014).
 *
 * Verifies the open/close behaviour, the per-item dispatch wiring,
 * and the disabled-state rules from UXD §D.1 and §C.4.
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

interface RenderOpts {
  initial?: Parameters<typeof GameProvider>[0]['initialState'];
  showMoves?: boolean;
}

function renderMenu(opts: RenderOpts = {}): {
  onOpenSettings: ReturnType<typeof vi.fn>;
  onOpenStats: ReturnType<typeof vi.fn>;
  onOpenHelp: ReturnType<typeof vi.fn>;
  onOpenMoveLog: ReturnType<typeof vi.fn>;
  onResign: ReturnType<typeof vi.fn>;
  onToggleShowMoves: ReturnType<typeof vi.fn>;
} {
  const onOpenSettings = vi.fn();
  const onOpenStats = vi.fn();
  const onOpenHelp = vi.fn();
  const onOpenMoveLog = vi.fn();
  const onResign = vi.fn();
  const onToggleShowMoves = vi.fn();
  render(
    <GameProvider
      rng={seededRng(1)}
      storage={new MemoryStorage()}
      initialState={opts.initial ?? initialGameState()}
      aiMoveDelayMs={0}
    >
      <HamburgerMenu
        showMoves={opts.showMoves ?? false}
        onToggleShowMoves={onToggleShowMoves}
        onOpenSettings={onOpenSettings}
        onOpenStats={onOpenStats}
        onOpenHelp={onOpenHelp}
        onOpenMoveLog={onOpenMoveLog}
        onResign={onResign}
      />
    </GameProvider>
  );
  return { onOpenSettings, onOpenStats, onOpenHelp, onOpenMoveLog, onResign, onToggleShowMoves };
}

describe('HamburgerMenu: trigger and open/close', () => {
  it('renders the trigger collapsed by default with the right ARIA attributes', () => {
    renderMenu();
    const trigger = screen.getByTestId('hamburger-button');
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveAttribute('aria-label', 'Open menu');
    expect(screen.queryByTestId('hamburger-menu')).toBeNull();
  });

  it('clicking the trigger opens the menu and updates aria-expanded', () => {
    renderMenu();
    fireEvent.click(screen.getByTestId('hamburger-button'));
    expect(screen.getByTestId('hamburger-menu')).toBeInTheDocument();
    expect(screen.getByTestId('hamburger-button')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('hamburger-button')).toHaveAttribute('aria-label', 'Close menu');
  });

  it('Escape closes the menu', () => {
    renderMenu();
    fireEvent.click(screen.getByTestId('hamburger-button'));
    expect(screen.getByTestId('hamburger-menu')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('hamburger-menu')).toBeNull();
  });

  it('clicking outside the menu closes it', () => {
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={new MemoryStorage()}
        initialState={initialGameState()}
      >
        <div data-testid="outside">outside</div>
        <HamburgerMenu
          showMoves={false}
          onToggleShowMoves={() => {}}
          onOpenSettings={() => {}}
          onOpenStats={() => {}}
          onOpenHelp={() => {}}
          onOpenMoveLog={() => {}}
          onResign={() => {}}
        />
      </GameProvider>
    );
    fireEvent.click(screen.getByTestId('hamburger-button'));
    expect(screen.getByTestId('hamburger-menu')).toBeInTheDocument();
    // Pointer-down outside closes.
    fireEvent.pointerDown(screen.getByTestId('outside'));
    expect(screen.queryByTestId('hamburger-menu')).toBeNull();
  });
});

describe('HamburgerMenu: items and disabled-state rules', () => {
  it('Undo and Reset are disabled when no in-turn move has been made', () => {
    renderMenu();
    fireEvent.click(screen.getByTestId('hamburger-button'));
    expect((screen.getByTestId('undo-button') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('reset-turn-button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('Show Moves is disabled until dice are rolled', () => {
    renderMenu();
    fireEvent.click(screen.getByTestId('hamburger-button'));
    expect((screen.getByTestId('show-moves-button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('Show Moves is enabled when dice are rolled, with aria-pressed reflecting state', () => {
    renderMenu({ initial: withRolledDice(1, 4), showMoves: true });
    fireEvent.click(screen.getByTestId('hamburger-button'));
    const item = screen.getByTestId('show-moves-button') as HTMLButtonElement;
    expect(item.disabled).toBe(false);
    expect(item.getAttribute('aria-pressed')).toBe('true');
    // Toggle items keep the menu open after activation.
    fireEvent.click(item);
    expect(screen.getByTestId('hamburger-menu')).toBeInTheDocument();
  });

  it('Resign is disabled once the game is over', () => {
    const initial = {
      ...initialGameState(),
      gameResult: {
        winner: 'black' as const,
        loser: 'white' as const,
        type: 'normal' as const,
        points: 1 as const,
      },
    };
    renderMenu({ initial });
    fireEvent.click(screen.getByTestId('hamburger-button'));
    expect((screen.getByTestId('resign-button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('Settings, Help, and Stats are always enabled and call their callbacks', () => {
    const { onOpenSettings, onOpenHelp, onOpenStats } = renderMenu();
    fireEvent.click(screen.getByTestId('hamburger-button'));
    fireEvent.click(screen.getByTestId('settings-button'));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    // Menu closes after the one-shot.
    expect(screen.queryByTestId('hamburger-menu')).toBeNull();
    fireEvent.click(screen.getByTestId('hamburger-button'));
    fireEvent.click(screen.getByTestId('help-button'));
    expect(onOpenHelp).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('hamburger-button'));
    fireEvent.click(screen.getByTestId('stats-button'));
    expect(onOpenStats).toHaveBeenCalledTimes(1);
  });

  it('Resign menu item invokes the parent resign opener', () => {
    const { onResign } = renderMenu();
    fireEvent.click(screen.getByTestId('hamburger-button'));
    fireEvent.click(screen.getByTestId('resign-button'));
    expect(onResign).toHaveBeenCalledTimes(1);
  });
});

describe('HamburgerMenu: New match item', () => {
  it('mid-match: shows confirm dialog before dispatching NewMatch', () => {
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
    renderMenu({ initial });
    fireEvent.click(screen.getByTestId('hamburger-button'));
    fireEvent.click(screen.getByTestId('new-game-button'));
    // Confirm dialog appears.
    expect(screen.getByTestId('new-match-confirm')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('new-match-cancel-button'));
    expect(screen.queryByTestId('new-match-confirm')).toBeNull();
  });

  it('match-over: dispatches NewGame directly with no confirm', () => {
    const initial = {
      ...initialGameState(),
      match: {
        target: 7,
        score: { white: 7, black: 0 },
        cubeValue: 1 as const,
        cubeOwner: 'center' as const,
        pendingOffer: null,
        isCrawfordGame: false,
        postCrawford: false,
      },
      gameResult: {
        winner: 'white' as const,
        loser: 'black' as const,
        type: 'normal' as const,
        points: 1 as const,
      },
    };
    renderMenu({ initial });
    fireEvent.click(screen.getByTestId('hamburger-button'));
    fireEvent.click(screen.getByTestId('new-game-button'));
    // No confirm dialog (match was over).
    expect(screen.queryByTestId('new-match-confirm')).toBeNull();
  });
});
