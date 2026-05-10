/**
 * Test helpers for asserting on the post-ADR-0015 lifted-checker
 * architecture.
 *
 * Pre-refactor, each `<Checker>` was rendered as a child of its
 * containing `<Point>` / `<Bar>` / `<OffTray>` group, so tests could do
 * `within(positionGroup).getAllByTestId('checker-white')` to count
 * checkers at a given position. With ADR-0015 every disc lives in a
 * single flat `<g data-testid="checkers-layer">` group at the SVG root
 * with `data-position` and `data-checker-side` attributes — so the
 * "checkers at this position" query is now an attribute selector.
 *
 * These helpers wrap that selector so the call sites stay readable.
 */

import { screen } from '@testing-library/react';
import type { Position } from '../../src/rules/board';

/**
 * All visible checkers (top of the stack only — i.e. `stackIndex < 5`)
 * at `(position, side)`. Returns the matching SVG `<g>` elements; tests
 * typically assert on `.length`.
 */
export function checkersAt(position: Position, side: 'white' | 'black'): Element[] {
  // Find the SVG root via the standard `data-testid="board-svg"`.
  const svg = screen.getByTestId('board-svg');
  const sel = `[data-testid="checkers-layer"] [data-checker-side="${side}"][data-position="${String(
    position
  )}"]`;
  return Array.from(svg.querySelectorAll(sel));
}
