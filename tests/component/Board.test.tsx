import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/App';
import { GameProvider } from '../../src/ui/GameProvider';
import { Board } from '../../src/ui/Board';
import { Controls } from '../../src/ui/Controls';
import { seededRng } from '../../src/dice/rng';
import { withRolledDice } from '../fixtures/state';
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

/**
 * Default render keeps dice = null so Sprint 2 tests (e.g. the Roll
 * button assertion that the display starts blank) keep passing.
 * Tests that need to make a move can pass pre-rolled dice via
 * `renderAppWith({ d1, d2 })`.
 */
function renderApp(): { storage: MemoryStorage } {
  const storage = new MemoryStorage();
  render(
    <GameProvider rng={seededRng(1)} storage={storage} aiMoveDelayMs={0}>
      <Controls />
      <Board />
    </GameProvider>
  );
  return { storage };
}

function renderAppWithDice(
  d1: 1 | 2 | 3 | 4 | 5 | 6,
  d2: 1 | 2 | 3 | 4 | 5 | 6
): {
  storage: MemoryStorage;
} {
  const storage = new MemoryStorage();
  const initial = withRolledDice(d1, d2);
  render(
    <GameProvider rng={seededRng(1)} storage={storage} initialState={initial} aiMoveDelayMs={0}>
      <Controls />
      <Board />
    </GameProvider>
  );
  return { storage };
}

describe('Board: starting position render', () => {
  it('renders 15 white and 15 black checkers in the starting position', () => {
    renderApp();
    const whites = screen.getAllByTestId('checker-white');
    const blacks = screen.getAllByTestId('checker-black');
    // The Point component caps visible stack at 5; counts of 5 are rendered as 5
    // checker circles plus a number label at index 4. So we expect:
    //   White: 24(2) + 13(5) + 8(3) + 6(5) = 15 visible (no overflow >5).
    //   Black: 1(2) + 12(5) + 17(3) + 19(5) = 15 visible (no overflow >5).
    expect(whites.length).toBe(15);
    expect(blacks.length).toBe(15);
  });

  it('mounts the dice tray (empty before any roll)', () => {
    // ADR-0014: when `dice === null` the tray renders nothing — no
    // rect, no "–" placeholder. The wrapper <g> still exists so the
    // layout slot is anchored. Once the player rolls, `die-1` /
    // `die-2` materialise (covered by the Roll-button test below).
    renderApp();
    expect(screen.getByTestId('dice-tray')).toBeInTheDocument();
    expect(screen.queryByTestId('die-1')).toBeNull();
    expect(screen.queryByTestId('die-2')).toBeNull();
  });

  it('mounts every numbered point as a hit-testable group', () => {
    renderApp();
    for (let i = 1; i <= 24; i++) {
      expect(screen.getByTestId(`position-${i}`)).toBeInTheDocument();
    }
    expect(screen.getByTestId('position-bar')).toBeInTheDocument();
    expect(screen.getByTestId('position-off')).toBeInTheDocument();
  });
});

describe('Roll button', () => {
  it('updates the dice display when clicked (deterministic via seeded RNG)', async () => {
    // ADR-0014: dice render nothing while `dice === null`. After the
    // Roll click, `die-1` / `die-2` appear with their rolled values.
    renderApp();
    expect(screen.queryByTestId('die-1')).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByTestId('roll-button'));
    const die1After = screen.getByTestId('die-1');
    const die2After = screen.getByTestId('die-2');
    expect(die1After.getAttribute('data-die-value')).toMatch(/^[1-6]$/);
    expect(die2After.getAttribute('data-die-value')).toMatch(/^[1-6]$/);
  });
});

describe('Click-and-click move flow', () => {
  it('moves one white checker from 24 to 23 via two pointerdowns', () => {
    renderAppWithDice(1, 4);
    const source = screen.getByTestId('hit-24');
    const dest = screen.getByTestId('hit-23');
    // First click: select source. We use fireEvent because user-event doesn't
    // synthesise pointerdown for the click() helper; the Board uses
    // pointerdown/up directly.

    fireEvent.pointerDown(source, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(source, { pointerId: 1, button: 0 });
    expect(screen.getByTestId('position-24').getAttribute('data-selected')).toBe('true');

    // Second click: commit to destination.
    fireEvent.pointerDown(dest, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(dest, { pointerId: 1, button: 0 });

    // Point 23 now has 1 white checker; point 24 now has 1.
    const p23 = screen.getByTestId('position-23');
    const p24 = screen.getByTestId('position-24');
    expect(within(p23).getAllByTestId('checker-white').length).toBe(1);
    expect(within(p24).getAllByTestId('checker-white').length).toBe(1);
  });
});

describe('Tap-source-twice cancels', () => {
  it('cancels the selection when the same source is tapped twice', () => {
    renderApp();

    const source = screen.getByTestId('hit-24');
    fireEvent.pointerDown(source, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(source, { pointerId: 1, button: 0 });
    expect(screen.getByTestId('position-24').getAttribute('data-selected')).toBe('true');
    fireEvent.pointerDown(source, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(source, { pointerId: 1, button: 0 });
    expect(screen.getByTestId('position-24').getAttribute('data-selected')).toBe('false');
  });
});

describe('App composition', () => {
  it('renders heading, controls, and board together', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Gammon');
    expect(screen.getByTestId('roll-button')).toBeInTheDocument();
    expect(screen.getByTestId('board-svg')).toBeInTheDocument();
  });
});

describe('GameProvider: hooks must be inside the provider', () => {
  it('useGameState throws when used outside the provider', () => {
    // Render Board with no provider: GameProvider's hooks must throw.
    expect(() => render(<Board />)).toThrow();
  });
});

describe('Bar and OffTray render checkers when occupied', () => {
  it('renders bar and off checkers when state has them', () => {
    // Build a state with bar/off populated, then render via initialState
    // override on the provider.
    const state = {
      schemaVersion: 6 as const,
      board: {
        points: Array.from({ length: 25 }, () => ({ count: 0, side: null as null })),
        bar: { white: 1, black: 1 },
        off: { white: 2, black: 1 },
      },
      sideToMove: 'white' as const,
      dice: null,
      diceRemaining: [],
      selection: null,
      lastTurnDanced: null,
      gameResult: null,
      turnSnapshots: [],
      humanSide: 'white' as const,
      aiDifficulty: 'intermediate' as const,
      match: { target: 7, score: { white: 0, black: 0 }, cubeValue: 1 as const },
      settings: {
        pipCountVisible: true,
        moveLogVisible: true,
        soundEnabled: false,
        theme: 'traditional' as const,
      },
      stats: {
        beginner: { gamesPlayed: 0, gamesWon: 0, pointsForHuman: 0, pointsForAI: 0 },
        intermediate: { gamesPlayed: 0, gamesWon: 0, pointsForHuman: 0, pointsForAI: 0 },
        expert: { gamesPlayed: 0, gamesWon: 0, pointsForHuman: 0, pointsForAI: 0 },
      },
      moveLog: [],
      previousDice: null,
      turnMoves: [],
      turnHits: [],
    };
    const storage = new MemoryStorage();
    render(
      <GameProvider rng={seededRng(0)} storage={storage} initialState={state} aiMoveDelayMs={0}>
        <Board />
      </GameProvider>
    );
    // The checker testid is the same regardless of where they live; they
    // should appear in the bar and off-tray groups.
    const bar = screen.getByTestId('position-bar');
    expect(within(bar).getAllByTestId('checker-white').length).toBe(1);
    expect(within(bar).getAllByTestId('checker-black').length).toBe(1);
    const off = screen.getByTestId('position-off');
    expect(within(off).getAllByTestId('checker-white').length).toBe(2);
    expect(within(off).getAllByTestId('checker-black').length).toBe(1);
  });
});

describe('Drag-and-drop move flow', () => {
  it('commits a move on pointerup over a different position when drag exceeded threshold', () => {
    // Drag from white's 13 to 11 (die value 2) — still hits an empty
    // point, easy to assert. We need a die that makes 13 -> 11 legal.
    renderAppWithDice(2, 5);

    const source = screen.getByTestId('hit-13');
    const dest = screen.getByTestId('hit-11');

    // pointerdown on source
    fireEvent.pointerDown(source, { pointerId: 1, button: 0, clientX: 100, clientY: 100 });
    // pointermove well past DRAG_THRESHOLD
    fireEvent.pointerMove(source, { pointerId: 1, clientX: 300, clientY: 100 });
    // pointerup on a different position
    fireEvent.pointerUp(dest, { pointerId: 1, button: 0, clientX: 300, clientY: 100 });

    const p13 = screen.getByTestId('position-13');
    const p11 = screen.getByTestId('position-11');
    // p13 was 5 → now 4; p11 was empty → now 1.
    expect(within(p13).getAllByTestId('checker-white').length).toBe(4);
    expect(within(p11).getAllByTestId('checker-white').length).toBe(1);
  });

  it('cancels via pointerup off-board when active drag has no target', () => {
    renderApp();

    const source = screen.getByTestId('hit-24');
    const svg = screen.getByTestId('board-svg');

    fireEvent.pointerDown(source, { pointerId: 1, button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(source, { pointerId: 1, clientX: 300, clientY: 100 });
    // Release on the SVG background (no data-position) — selection should clear.
    fireEvent.pointerUp(svg, { pointerId: 1, button: 0, clientX: 1, clientY: 1 });

    expect(screen.getByTestId('position-24').getAttribute('data-selected')).toBe('false');
  });

  it('pointercancel clears the in-progress drag', () => {
    renderApp();

    const source = screen.getByTestId('hit-24');
    fireEvent.pointerDown(source, { pointerId: 1, button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(source, { pointerId: 1, clientX: 300, clientY: 100 });
    fireEvent.pointerCancel(source, { pointerId: 1 });
    // Subsequent pointerup with no drag should be a no-op (covered by branch).
    fireEvent.pointerUp(source, { pointerId: 1, button: 0 });
    // No assertion error means the branch ran cleanly.
    expect(screen.getByTestId('position-24')).toBeInTheDocument();
  });

  it('ignores pointerdown on positions that are not the moving side', () => {
    renderApp();

    // Point 1 has black checkers; white is to move. Tap should not select.
    const source = screen.getByTestId('hit-1');
    fireEvent.pointerDown(source, { pointerId: 1, button: 0, clientX: 0, clientY: 0 });
    fireEvent.pointerUp(source, { pointerId: 1, button: 0 });
    expect(screen.getByTestId('position-1').getAttribute('data-selected')).toBe('false');
  });

  it('ignores pointerdown on the SVG background (no data-position ancestor)', () => {
    renderApp();

    const svg = screen.getByTestId('board-svg');
    fireEvent.pointerDown(svg, { pointerId: 1, button: 0, clientX: 1, clientY: 1 });
    // No selection should appear anywhere.
    expect(screen.getByTestId('position-1').getAttribute('data-selected')).toBe('false');
    expect(screen.getByTestId('position-24').getAttribute('data-selected')).toBe('false');
  });

  it('NewGame button resets the board', () => {
    renderAppWithDice(1, 4);

    const source = screen.getByTestId('hit-24');
    const dest = screen.getByTestId('hit-23');
    fireEvent.pointerDown(source, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(source, { pointerId: 1, button: 0 });
    fireEvent.pointerDown(dest, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(dest, { pointerId: 1, button: 0 });
    // After move, point 23 has 1 checker.
    expect(within(screen.getByTestId('position-23')).getAllByTestId('checker-white').length).toBe(
      1
    );
    fireEvent.click(screen.getByTestId('new-game-button'));
    // Now point 23 is empty (initial position), point 24 has 2 again.
    expect(within(screen.getByTestId('position-23')).queryAllByTestId('checker-white').length).toBe(
      0
    );
    expect(within(screen.getByTestId('position-24')).getAllByTestId('checker-white').length).toBe(
      2
    );
  });

  it('persistence: a saved game is restored on a fresh provider', () => {
    const storage = new MemoryStorage();
    const first = render(
      <GameProvider rng={seededRng(0)} storage={storage}>
        <Controls />
        <Board />
      </GameProvider>
    );

    fireEvent.click(screen.getByTestId('roll-button'));
    const die1 = screen.getByTestId('die-1').getAttribute('data-die-value');
    expect(die1).toMatch(/^[1-6]$/);
    first.unmount();
    // Mount a fresh tree (not rerender, which requires the same root).
    render(
      <GameProvider rng={seededRng(0)} storage={storage}>
        <Controls />
        <Board />
      </GameProvider>
    );
    const die1Again = screen.getByTestId('die-1').getAttribute('data-die-value');
    expect(die1Again).toBe(die1);
  });

  it('GameProvider with storage=null skips persistence cleanly', () => {
    const { unmount } = render(
      <GameProvider rng={seededRng(0)} storage={null}>
        <Controls />
        <Board />
      </GameProvider>
    );

    fireEvent.click(screen.getByTestId('roll-button'));
    expect(screen.getByTestId('die-1').getAttribute('data-die-value')).toMatch(/^[1-6]$/);
    unmount();
  });

  it('useGameDispatch throws when used outside the provider', () => {
    expect(() => render(<Controls />)).toThrow();
  });
});
