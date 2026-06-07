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
  onOpenHelp: ReturnType<typeof vi.fn>;
  onOpenMoveLog: ReturnType<typeof vi.fn>;
  onOpenAbout: ReturnType<typeof vi.fn>;
  onResign: ReturnType<typeof vi.fn>;
  onToggleShowMoves: ReturnType<typeof vi.fn>;
} {
  const onOpenSettings = vi.fn();
  const onOpenHelp = vi.fn();
  const onOpenMoveLog = vi.fn();
  const onOpenAbout = vi.fn();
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
        onOpenHelp={onOpenHelp}
        onOpenMoveLog={onOpenMoveLog}
        onOpenAbout={onOpenAbout}
        onResign={onResign}
      />
    </GameProvider>
  );
  return {
    onOpenSettings,
    onOpenHelp,
    onOpenMoveLog,
    onOpenAbout,
    onResign,
    onToggleShowMoves,
  };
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
          onOpenHelp={() => {}}
          onOpenMoveLog={() => {}}
          onOpenAbout={() => {}}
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

  it('Settings and Help are always enabled and call their callbacks', () => {
    const { onOpenSettings, onOpenHelp } = renderMenu();
    fireEvent.click(screen.getByTestId('hamburger-button'));
    fireEvent.click(screen.getByTestId('settings-button'));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    // Menu closes after the one-shot.
    expect(screen.queryByTestId('hamburger-menu')).toBeNull();
    fireEvent.click(screen.getByTestId('hamburger-button'));
    fireEvent.click(screen.getByTestId('help-button'));
    expect(onOpenHelp).toHaveBeenCalledTimes(1);
  });

  it('Stats menu item has been removed (Stats lives inside Settings only)', () => {
    renderMenu();
    fireEvent.click(screen.getByTestId('hamburger-button'));
    expect(screen.queryByTestId('stats-button')).toBeNull();
  });

  it('Resign menu item invokes the parent resign opener', () => {
    const { onResign } = renderMenu();
    fireEvent.click(screen.getByTestId('hamburger-button'));
    fireEvent.click(screen.getByTestId('resign-button'));
    expect(onResign).toHaveBeenCalledTimes(1);
  });

  it('About is the last menu item and invokes the parent opener', () => {
    const { onOpenAbout } = renderMenu();
    fireEvent.click(screen.getByTestId('hamburger-button'));
    const aboutItem = screen.getByTestId('about-button');
    expect(aboutItem).toBeInTheDocument();
    // Last item: no menuitem follows it in tab order.
    const items = Array.from(
      document.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"]')
    );
    expect(items[items.length - 1]).toBe(aboutItem);
    fireEvent.click(aboutItem);
    expect(onOpenAbout).toHaveBeenCalledTimes(1);
    // Menu closes after the one-shot.
    expect(screen.queryByTestId('hamburger-menu')).toBeNull();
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

describe('HamburgerMenu: short-viewport overflow (bug 2026-05-29)', () => {
  // On phone-landscape (height ~ 375 px) the menu was tall enough to
  // run off the bottom of the viewport — up to 8 items + 2 dividers
  // + the info group adds ~500 px. The fix caps height at
  // `calc(100vh - hamburger - 16px)` and adds overflow-y: auto so the
  // list scrolls when it doesn't fit. Source-file check because
  // jsdom doesn't reliably resolve viewport-relative CSS values.
  it('the .gammon-menu rule declares max-height and overflow-y', async () => {
    const path = await import('node:path');
    const fs = await import('node:fs/promises');
    const cssPath = path.join(process.cwd(), 'src', 'styles.css');
    const css = await fs.readFile(cssPath, 'utf-8');
    // Match the .gammon-menu block (not other selectors).
    const block = /\.gammon-menu\s*\{[^}]+\}/.exec(css);
    expect(block, '.gammon-menu rule not found').not.toBeNull();
    expect(block![0]).toMatch(/max-height\s*:/);
    expect(block![0]).toMatch(/overflow-y\s*:\s*auto/);
  });
});
