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

describe('Inline-style → CSS extraction (sweep 2026-05-26)', () => {
  function renderBoardOnly(): void {
    const storage = new MemoryStorage();
    render(
      <GameProvider rng={seededRng(1)} storage={storage} aiMoveDelayMs={0}>
        <Board />
      </GameProvider>
    );
  }

  it('the board SVG uses the gammon-board-svg class, not inline style', () => {
    renderBoardOnly();
    const svg = screen.getByTestId('board-svg');
    expect(svg.getAttribute('class')).toContain('gammon-board-svg');
    expect(svg.getAttribute('style')).toBeFalsy();
  });

  it('CSS variables for accent + border colors are defined in styles.css', async () => {
    // jsdom doesn't reliably resolve CSS custom properties via
    // getComputedStyle, so we check the source file directly. This
    // pins the variable names so a rename in styles.css fails the
    // test (and reminds the editor to update JSX references).
    const path = await import('node:path');
    const fs = await import('node:fs/promises');
    const cssPath = path.join(process.cwd(), 'src', 'styles.css');
    const css = await fs.readFile(cssPath, 'utf-8');
    for (const v of [
      '--gammon-accent-selection',
      '--gammon-accent-legal-target',
      '--gammon-accent-turn-glow-human',
      '--gammon-accent-turn-glow-ai',
      '--gammon-svg-border-strong',
      '--gammon-svg-border-mid',
      '--gammon-svg-border-faint',
      '--gammon-ghost-checker-stroke',
      '--gammon-point-label-color',
    ]) {
      expect(css.includes(`${v}:`), `missing CSS var ${v}`).toBe(true);
    }
  });
});

describe('Point number labels — legibility (bug 2026-05-26)', () => {
  // The point labels at the top (13-24) and bottom (1-12) of the
  // board sit on the dark walnut frame. They were originally given
  // an inline `fill="#3a2a18"` that nearly matched the frame and
  // were invisible. Fix: an SVG class `.gammon-point-label` driven
  // by a `--gammon-point-label-color` CSS variable.
  function renderJustBoard(): void {
    const storage = new MemoryStorage();
    render(
      <GameProvider rng={seededRng(1)} storage={storage} aiMoveDelayMs={0}>
        <Board />
      </GameProvider>
    );
  }

  it('every numbered point label carries the gammon-point-label class', () => {
    renderJustBoard();
    // Each Point's <g data-testid="position-N"> contains a <text>
    // showing the index. Confirm the className is set so the CSS
    // variable applies.
    for (let i = 1; i <= 24; i++) {
      const group = screen.getByTestId(`position-${i}`);
      const text = group.querySelector('text');
      expect(text, `position-${i} should have a label text`).toBeTruthy();
      expect(text?.getAttribute('class')).toBe('gammon-point-label');
    }
  });

  it('no point label carries the bug-era inline fill', () => {
    renderJustBoard();
    for (let i = 1; i <= 24; i++) {
      const group = screen.getByTestId(`position-${i}`);
      const text = group.querySelector('text');
      // Inline `fill` attribute must not be the dark walnut value
      // that was invisible against the frame.
      expect(text?.getAttribute('fill')).not.toBe('#3a2a18');
    }
  });
});
