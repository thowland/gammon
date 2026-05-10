/**
 * Sprint 3 component tests for the legal-destination highlights and
 * illegal-drop rejection introduced by the rules engine integration.
 *
 * The Sprint 2 Board.test.tsx still exercises the broader render and
 * input-flow surface; this file focuses on the new behaviour.
 */
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../../src/ui/GameProvider';
import { Board } from '../../src/ui/Board';
import { initialGameState } from '../../src/state/game';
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

function renderWithDice(d1: 1 | 2 | 3 | 4 | 5 | 6, d2: 1 | 2 | 3 | 4 | 5 | 6): void {
  const storage = new MemoryStorage();
  const initial = withRolledDice(d1, d2);
  render(
    <GameProvider rng={seededRng(0)} storage={storage} initialState={initial} aiMoveDelayMs={0}>
      <Board />
    </GameProvider>
  );
}

describe('Board: tap-to-show-legal-destinations', () => {
  it('highlights only the legal targets after a source tap', () => {
    renderWithDice(1, 4);

    // Tap point 24 (white source).
    const source = screen.getByTestId('hit-24');
    fireEvent.pointerDown(source, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(source, { pointerId: 1, button: 0 });
    expect(screen.getByTestId('position-24').getAttribute('data-selected')).toBe('true');

    // Legal destinations: 23 (die 1) and 20 (die 4) — both empty in
    // starting position.
    expect(screen.getByTestId('position-23').getAttribute('data-legal-target')).toBe('true');
    expect(screen.getByTestId('position-20').getAttribute('data-legal-target')).toBe('true');
    // Some clearly-illegal positions are NOT marked.
    expect(screen.getByTestId('position-22').getAttribute('data-legal-target')).toBe('false');
    expect(screen.getByTestId('position-12').getAttribute('data-legal-target')).toBe('false');
    // The visible legal-target ring renders for every legal target —
    // ADR-0014 moved this to a top-level overlay so tall stacks
    // (point 6 starts with 5 checkers) don't occlude it.
    expect(screen.queryByTestId('legal-target-23')).not.toBeNull();
    expect(screen.queryByTestId('legal-target-20')).not.toBeNull();
    // The overlay group is present and pointer-events: none.
    const overlay = screen.queryByTestId('legal-targets-overlay');
    expect(overlay).not.toBeNull();
    expect(overlay?.getAttribute('pointer-events')).toBe('none');
  });

  it('legal-target ring renders ABOVE tall checker stacks (ADR-0014 z-index fix)', () => {
    // Pick a roll that makes point 6 a legal destination from point
    // 8 (8 -> 6 via die 2). Point 6 starts with 5 white checkers — a
    // tall stack that previously occluded the legal-target ring when
    // it lived inside the point's <g>. After the overlay refactor
    // the ring sits in document order AFTER the point's stack so the
    // SVG paint order draws it on top.
    renderWithDice(2, 5);
    const source = screen.getByTestId('hit-8');
    fireEvent.pointerDown(source, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(source, { pointerId: 1, button: 0 });
    const ring = screen.queryByTestId('legal-target-6');
    expect(ring).not.toBeNull();
    // The ring is a child of the legal-targets-overlay <g>.
    const overlay = screen.getByTestId('legal-targets-overlay');
    expect(overlay.contains(ring!)).toBe(true);
    expect(ring?.getAttribute('data-legal-target-overlay')).toBe('true');
  });

  it('clears highlights when the selection is cancelled', () => {
    renderWithDice(1, 4);
    const source = screen.getByTestId('hit-24');
    fireEvent.pointerDown(source, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(source, { pointerId: 1, button: 0 });
    // Tap source again to cancel.
    fireEvent.pointerDown(source, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(source, { pointerId: 1, button: 0 });
    expect(screen.getByTestId('position-24').getAttribute('data-selected')).toBe('false');
    // No legal-target rings remain.
    expect(screen.queryByTestId('legal-target-23')).toBeNull();
  });
});

describe('Board: illegal placement rejected by the reducer', () => {
  it('illegal click-to-click drop leaves the source unchanged', () => {
    renderWithDice(1, 4);

    const source = screen.getByTestId('hit-24');
    const dest = screen.getByTestId('hit-18');
    // Select source.
    fireEvent.pointerDown(source, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(source, { pointerId: 1, button: 0 });
    // Drop on point 18 (would need a 6 — illegal under (1, 4)).
    fireEvent.pointerDown(dest, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(dest, { pointerId: 1, button: 0 });

    // Point 24 still has 2 white checkers; 18 still empty.
    expect(
      screen.getByTestId('position-24').querySelectorAll('[data-testid="checker-white"]')
    ).toHaveLength(2);
    expect(
      screen.getByTestId('position-18').querySelectorAll('[data-testid="checker-white"]')
    ).toHaveLength(0);
    // Selection cleared (UI returned to neutral state).
    expect(screen.getByTestId('position-24').getAttribute('data-selected')).toBe('false');
  });

  it('illegal drag drop snaps back (state unchanged)', () => {
    renderWithDice(1, 4);

    const source = screen.getByTestId('hit-24');
    const dest = screen.getByTestId('hit-18');
    fireEvent.pointerDown(source, { pointerId: 1, button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(source, { pointerId: 1, clientX: 300, clientY: 100 });
    fireEvent.pointerUp(dest, { pointerId: 1, button: 0, clientX: 300, clientY: 100 });

    expect(
      screen.getByTestId('position-24').querySelectorAll('[data-testid="checker-white"]')
    ).toHaveLength(2);
    expect(
      screen.getByTestId('position-18').querySelectorAll('[data-testid="checker-white"]')
    ).toHaveLength(0);
  });
});

describe('Board: drag-over-legal feedback flag', () => {
  it('SVG carries data-drag-over-legal=true when the pointer is over a legal target during drag', () => {
    renderWithDice(1, 4);

    const source = screen.getByTestId('hit-24');
    const legalDest = screen.getByTestId('hit-23'); // die 1 -> legal
    fireEvent.pointerDown(source, {
      pointerId: 1,
      button: 0,
      clientX: 100,
      clientY: 100,
    });
    // Move past threshold and over a legal target.
    fireEvent.pointerMove(legalDest, {
      pointerId: 1,
      clientX: 300,
      clientY: 100,
    });
    expect(screen.getByTestId('board-svg').getAttribute('data-drag-over-legal')).toBe('true');

    // Now move to an illegal target.
    const illegalDest = screen.getByTestId('hit-22'); // die 2 not in dice
    fireEvent.pointerMove(illegalDest, {
      pointerId: 1,
      clientX: 350,
      clientY: 100,
    });
    expect(screen.getByTestId('board-svg').getAttribute('data-drag-over-legal')).toBe('false');
  });
});

describe('Board: bar-entry-only when on the bar', () => {
  it('selecting a non-bar source while a checker is on the bar shows no legal destinations', () => {
    const storage = new MemoryStorage();
    const start = initialGameState();
    // Move one checker from 24 to bar manually for the fixture.
    const points = start.board.points.slice();
    const p24 = points[24]!;
    points[24] = { count: p24.count - 1, side: p24.side };
    const initial = withRolledDice(1, 4, {
      board: {
        points,
        bar: { white: 1, black: 0 },
        off: start.board.off,
      },
    });
    render(
      <GameProvider rng={seededRng(0)} storage={storage} initialState={initial}>
        <Board />
      </GameProvider>
    );

    // Tap point 13 (white has 5 checkers there). Source becomes selected
    // visually, but no legal targets light up because bar entry takes
    // priority.
    const wrong = screen.getByTestId('hit-13');
    fireEvent.pointerDown(wrong, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(wrong, { pointerId: 1, button: 0 });
    // No legal-target rings anywhere.
    for (let i = 1; i <= 24; i++) {
      const el = screen.getByTestId(`position-${i}`);
      expect(el.getAttribute('data-legal-target')).toBe('false');
    }

    // Now select the bar; legal targets are 24 and 21.
    // Tap source-twice to cancel previous selection first.
    fireEvent.pointerDown(wrong, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(wrong, { pointerId: 1, button: 0 });
    const bar = screen.getByTestId('position-bar');
    fireEvent.pointerDown(bar, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(bar, { pointerId: 1, button: 0 });
    expect(screen.getByTestId('position-24').getAttribute('data-legal-target')).toBe('true');
    expect(screen.getByTestId('position-21').getAttribute('data-legal-target')).toBe('true');
  });
});
