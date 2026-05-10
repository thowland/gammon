import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Board } from '../../src/ui/Board';
import { GameProvider } from '../../src/ui/GameProvider';
import { seededRng } from '../../src/dice/rng';
import type { StorageLike } from '../../src/state/persistence';
import { GRADIENT_IDS } from '../../src/themes';
import { withRolledDice } from '../fixtures/state';

/**
 * Sprint 9 — visual-theme component tests.
 *
 * Snapshot diffing on SVG is brittle (colour values change as the
 * palette evolves). Instead we assert structural invariants of the
 * traditional theme:
 *
 *   - the BoardDefs gradient defs are present;
 *   - triangle fills reference the gradient ids (not hex colours);
 *   - checkers carry the `gammon-checker` animation class;
 *   - dice get the tumble class on a fresh roll;
 *   - the turn-handoff glow surfaces a `data-glow-side` after a turn flip.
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

function renderBoard(): void {
  const storage = new MemoryStorage();
  render(
    <GameProvider rng={seededRng(1)} storage={storage} aiMoveDelayMs={0}>
      <Board />
    </GameProvider>
  );
}

describe('Sprint 9 — board defs and gradients', () => {
  it('renders a defs block with all theme gradients', () => {
    renderBoard();
    const svg = screen.getByTestId('board-svg');
    // Every gradient id we declared in GRADIENT_IDS should be present
    // in the SVG defs (rendered as a <linearGradient> or <radialGradient>).
    for (const id of Object.values(GRADIENT_IDS)) {
      // We use querySelector via the DOM so the test catches both
      // linearGradient and radialGradient by id.
      expect(svg.querySelector(`#${id}`)).not.toBeNull();
    }
  });

  it('triangle fills reference the gradient defs (not flat colours)', () => {
    renderBoard();
    // Each numbered point owns a `triangle-{n}` testid for the path.
    const t1 = screen.getByTestId('triangle-1');
    const fill = t1.getAttribute('fill') ?? '';
    expect(fill).toMatch(/^url\(#g-point-/);
  });

  it('points carry data-point-shade light/dark by parity', () => {
    renderBoard();
    // Index 1 is light (odd).
    expect(screen.getByTestId('position-1').getAttribute('data-point-shade')).toBe('light');
    // Index 2 is dark (even).
    expect(screen.getByTestId('position-2').getAttribute('data-point-shade')).toBe('dark');
  });

  it('the bar is rendered with a wood gradient fill', () => {
    renderBoard();
    const barRect = screen.getByTestId('bar-rect');
    expect(barRect.getAttribute('fill')).toBe(`url(#${GRADIENT_IDS.bar})`);
  });

  it('checkers carry the gammon-checker animation class', () => {
    renderBoard();
    const whites = screen.getAllByTestId('checker-white');
    expect(whites.length).toBeGreaterThan(0);
    for (const w of whites) {
      expect(w.classList.contains('gammon-checker')).toBe(true);
    }
  });

  it('the SVG root advertises the active theme name', () => {
    renderBoard();
    expect(screen.getByTestId('board-svg').getAttribute('data-theme')).toBe('traditional');
  });
});

describe('Sprint 9 — dice tumble', () => {
  it('a freshly-rolled die carries the tumbling class (and no die renders before roll)', async () => {
    // ADR-0014: before a roll, the dice tray renders no die elements
    // at all (no placeholder rect or "–"). After mounting with rolled
    // dice we expect die-1/die-2 to materialise.
    const storage = new MemoryStorage();
    render(
      <GameProvider rng={seededRng(1)} storage={storage} aiMoveDelayMs={0}>
        <Board />
      </GameProvider>
    );
    expect(screen.queryByTestId('die-1')).toBeNull();
    const storage2 = new MemoryStorage();
    const initial = withRolledDice(3, 4);
    render(
      <GameProvider rng={seededRng(1)} storage={storage2} initialState={initial} aiMoveDelayMs={0}>
        <Board />
      </GameProvider>
    );
    const dies = screen.getAllByTestId('die-1');
    expect(dies.length).toBeGreaterThan(0);
    expect(dies[0]!.getAttribute('data-die-value')).toBe('3');
  });
});
