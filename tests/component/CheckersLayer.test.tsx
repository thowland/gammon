/**
 * Component test for the lifted-checker architecture (ADR-0015).
 *
 * What we want to assert:
 *
 *   1. Every checker carries a stable `data-checker-id` so React's
 *      reconciliation reuses the same SVG group across moves.
 *   2. The slot identity at the source position before a move equals
 *      the slot identity at the destination position after the move
 *      — i.e., the move animates rather than teleports.
 *   3. Stacks > 5 keep the over-cap slots mounted (opacity 0) instead
 *      of unmounting them.
 *   4. Both human moves AND AI moves go through the same code path
 *      (we don't double-test by side; a single MoveChecker dispatched
 *      between renders is what matters).
 */

import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Board } from '../../src/ui/Board';
import { GameProvider } from '../../src/ui/GameProvider';
import { Controls } from '../../src/ui/Controls';
import { seededRng } from '../../src/dice/rng';
import { withRolledDice } from '../fixtures/state';
import { initialBoard, placeChecker, removeChecker } from '../../src/rules/board';
import { initialGameState, type GameState } from '../../src/state/game';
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

function getCheckerByPosition(position: string | number, side: 'white' | 'black'): Element[] {
  const layer = screen.getByTestId('checkers-layer');
  const sel = `[data-checker-side="${side}"][data-position="${String(position)}"]`;
  return Array.from(layer.querySelectorAll(sel));
}

describe('CheckersLayer — ADR-0015 sliding animation', () => {
  it('renders all 30 checkers in a single flat overlay group', () => {
    render(
      <GameProvider rng={seededRng(1)} storage={null} aiMoveDelayMs={0}>
        <Board />
      </GameProvider>
    );
    const layer = screen.getByTestId('checkers-layer');
    expect(layer).toBeInTheDocument();
    expect(layer.querySelectorAll('[data-checker-side="white"]').length).toBe(15);
    expect(layer.querySelectorAll('[data-checker-side="black"]').length).toBe(15);
  });

  it('every checker carries a stable per-side identity (white-0..white-14 / black-0..black-14)', () => {
    render(
      <GameProvider rng={seededRng(1)} storage={null} aiMoveDelayMs={0}>
        <Board />
      </GameProvider>
    );
    const layer = screen.getByTestId('checkers-layer');
    for (let i = 0; i < 15; i++) {
      expect(layer.querySelector(`[data-checker-id="white-${i}"]`)).not.toBeNull();
      expect(layer.querySelector(`[data-checker-id="black-${i}"]`)).not.toBeNull();
    }
  });

  it('a move preserves the slot identity (no teleport — the same DOM node moves)', () => {
    const storage = new MemoryStorage();
    render(
      <GameProvider
        rng={seededRng(1)}
        storage={storage}
        initialState={withRolledDice(1, 4)}
        aiMoveDelayMs={0}
      >
        <Controls />
        <Board />
      </GameProvider>
    );

    // Capture the slot id of the top white checker at point 24 before
    // the move. There are 2 whites at 24 in the starting position;
    // they are slots `white-13` and `white-14` per buildInitialSlots'
    // canonical order. The TOP slot — the one that will be lifted off
    // by the move — is the highest-stackIndex slot at (white, 24).
    const beforeAt24 = getCheckerByPosition(24, 'white');
    expect(beforeAt24).toHaveLength(2);
    const topAt24 = beforeAt24
      .map((el) => ({
        el,
        stack: Number(el.getAttribute('data-stack-index') ?? 0),
        id: el.getAttribute('data-checker-id'),
      }))
      .sort((a, b) => b.stack - a.stack)[0]!;
    const expectedMovedId = topAt24.id;

    // Click 24 -> 23 (die 1).
    const source = screen.getByTestId('hit-24');
    const dest = screen.getByTestId('hit-23');
    fireEvent.pointerDown(source, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(source, { pointerId: 1, button: 0 });
    fireEvent.pointerDown(dest, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(dest, { pointerId: 1, button: 0 });

    const afterAt23 = getCheckerByPosition(23, 'white');
    expect(afterAt23).toHaveLength(1);
    // The slot id at 23 must match the one previously at the top of 24.
    expect(afterAt23[0]?.getAttribute('data-checker-id')).toBe(expectedMovedId);
  });

  it('a hit moves both checkers with stable slot identities', () => {
    // Set up a state where white plays 8 -> 5 hitting a black blot.
    let board = initialBoard();
    // Place a black blot on 5 by removing all whites there and placing one black.
    // White starts with 5 on point 6 — point 5 is empty in the initial
    // board, so we just place the black blot.
    board = placeChecker(board, 'black', 5);
    // White on point 8 — it has 3 in initial. Adding more isn't needed.
    // Make sure 5 has just the one black blot. The standard board has
    // no whites on 5 by default, so we're good.
    const initialState: GameState = {
      ...initialGameState(),
      board,
      dice: { d1: 3, d2: 4 },
      diceRemaining: [3, 4],
      turnSnapshots: [{ board, diceRemaining: [3, 4] }],
    };
    render(
      <GameProvider rng={seededRng(1)} storage={null} initialState={initialState} aiMoveDelayMs={0}>
        <Controls />
        <Board />
      </GameProvider>
    );

    // Before: white at 8 has its slots, black at 5 has one slot.
    const blackBlotIdBefore = getCheckerByPosition(5, 'black')[0]?.getAttribute('data-checker-id');
    expect(blackBlotIdBefore).toBeTruthy();
    const whitesAt8Before = getCheckerByPosition(8, 'white');
    expect(whitesAt8Before.length).toBeGreaterThan(0);
    const topWhiteAt8 = whitesAt8Before
      .map((el) => ({
        id: el.getAttribute('data-checker-id'),
        stack: Number(el.getAttribute('data-stack-index') ?? 0),
      }))
      .sort((a, b) => b.stack - a.stack)[0]!;
    const expectedWhiteId = topWhiteAt8.id;

    // Click 8 -> 5.
    const source = screen.getByTestId('hit-8');
    const dest = screen.getByTestId('hit-5');
    fireEvent.pointerDown(source, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(source, { pointerId: 1, button: 0 });
    fireEvent.pointerDown(dest, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(dest, { pointerId: 1, button: 0 });

    // After: white slot at 5 matches `expectedWhiteId`; the black blot
    // slot id is now on the bar.
    const whiteAt5After = getCheckerByPosition(5, 'white');
    expect(whiteAt5After).toHaveLength(1);
    expect(whiteAt5After[0]?.getAttribute('data-checker-id')).toBe(expectedWhiteId);
    const blackOnBar = getCheckerByPosition('bar', 'black');
    expect(blackOnBar).toHaveLength(1);
    expect(blackOnBar[0]?.getAttribute('data-checker-id')).toBe(blackBlotIdBefore);
  });

  it('keeps over-cap stack slots in the DOM with opacity 0', () => {
    // Make point 6 a 6-tall white stack — one over the visible cap.
    let board = initialBoard();
    // Initial board has 5 on point 6; add a 6th by removing one from 8
    // and placing on 6.
    board = removeChecker(board, 'white', 8);
    board = placeChecker(board, 'white', 6);
    const initialState: GameState = {
      ...initialGameState(),
      board,
    };
    render(
      <GameProvider rng={seededRng(1)} storage={null} initialState={initialState} aiMoveDelayMs={0}>
        <Board />
      </GameProvider>
    );
    const at6 = getCheckerByPosition(6, 'white');
    expect(at6).toHaveLength(6);
    // Five visible (opacity 1) + one hidden (opacity 0). After the
    // Safari-fix refactor (transform/opacity moved into the inline
    // CSS `style` so transitions actually run on WebKit), opacity
    // lives in `style.opacity` rather than the SVG attribute.
    const isHidden = (el: Element): boolean =>
      (el as HTMLElement).style.opacity === '0' || el.getAttribute('opacity') === '0';
    const visibleCount = at6.filter((el) => !isHidden(el)).length;
    const hiddenCount = at6.filter(isHidden).length;
    expect(visibleCount).toBe(5);
    expect(hiddenCount).toBe(1);
  });

  it('shows the over-cap count label when a stack exceeds 5', () => {
    let board = initialBoard();
    // Initial board has 5 on point 6; add a 6th by stealing from 8.
    board = removeChecker(board, 'white', 8);
    board = placeChecker(board, 'white', 6);
    const initialState: GameState = {
      ...initialGameState(),
      board,
    };
    render(
      <GameProvider rng={seededRng(1)} storage={null} initialState={initialState} aiMoveDelayMs={0}>
        <Board />
      </GameProvider>
    );
    const label = screen.getByTestId('stack-count-6');
    expect(label.textContent).toBe('6');
  });

  it('initial render does not animate (no transition origin to an old position)', () => {
    // The animation invariant is: when slots are first built, the
    // checker `<g>` mounts with its `transform` already at its final
    // coordinates — there is no previous position the browser would
    // interpolate from. In practice the CSS rule's transition fires
    // only when a transform mutates from one value to another, so a
    // first-mount `transform="translate(...)"` produces no animation.
    // We assert the structural fact: the first render's slots reflect
    // the loaded board exactly.
    render(
      <GameProvider rng={seededRng(1)} storage={null} aiMoveDelayMs={0}>
        <Board />
      </GameProvider>
    );
    // Sanity: 2 whites at 24 means slots were built from initialBoard().
    expect(getCheckerByPosition(24, 'white')).toHaveLength(2);
    // The class name guarantees the CSS transition rule applies — the
    // first-mount transform is the absolute starting position for the
    // transition, which means subsequent moves will animate. Assert
    // both checkers carry the class.
    const whitesAt24 = getCheckerByPosition(24, 'white');
    for (const el of whitesAt24) {
      expect(el.classList.contains('gammon-checker')).toBe(true);
    }
  });
});

describe('CheckersLayer — rim is theme-driven (bug 2026-05-29)', () => {
  // The previous implementation imported `traditionalColors` directly
  // so the rim stayed at the traditional walnut value regardless of
  // active theme. In high-contrast the rim should switch to white for
  // black checkers (so they're distinguishable from black triangles);
  // this regression asserts the stroke is a `var(--gammon-...)`
  // reference, not a literal colour.
  function renderInitial() {
    const storage = new MemoryStorage();
    render(
      <GameProvider rng={seededRng(1)} storage={storage} aiMoveDelayMs={0}>
        <Board />
      </GameProvider>
    );
  }

  it('black checker outer circle stroke is var(--gammon-checker-black-rim)', () => {
    renderInitial();
    const blacks = screen.getAllByTestId('checker-black');
    expect(blacks.length).toBeGreaterThan(0);
    const outer = blacks[0]!.querySelector('circle');
    expect(outer?.getAttribute('stroke')).toBe('var(--gammon-checker-black-rim)');
  });

  it('white checker outer circle stroke is var(--gammon-checker-white-rim)', () => {
    renderInitial();
    const whites = screen.getAllByTestId('checker-white');
    expect(whites.length).toBeGreaterThan(0);
    const outer = whites[0]!.querySelector('circle');
    expect(outer?.getAttribute('stroke')).toBe('var(--gammon-checker-white-rim)');
  });
});
