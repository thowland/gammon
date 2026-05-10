/**
 * Pip count for Gammon — Sprint 8.
 *
 * The pip count is a single integer per side that summarises how many
 * pips that side still needs to roll to bear off all 15 checkers,
 * assuming no obstruction (a "race" estimate).
 *
 * Convention used by this codebase (see `rules/board.ts`):
 *   - White moves 24 -> 1 and bears off from points 1..6. From point
 *     `p`, white needs `p` pips to bear off.
 *   - Black moves 1 -> 24 and bears off from points 19..24. From point
 *     `p`, black needs `25 - p` pips to bear off.
 *
 * Per-side total = sum over each occupied own-point of
 *   `count * distance_to_off`, plus 25 pips per checker on the bar
 * (a barred checker must traverse the full 24 points back to its
 * starting edge, then bear off — 24 + the pip the bar entry costs ==
 * 25 in the standard convention). Checkers already in the off-tray
 * contribute 0.
 *
 * Standard starting position is 167-167.
 *
 * Architectural invariants (CLAUDE.md):
 *   - Pure module: no DOM, no React, no `localStorage`, no `window`.
 *   - No imports from `react`, `react-dom`, or anything in `src/ui/`.
 */

import type { Board, Side } from './board';

/** Distance in pips a single checker on `point` would need to bear off. */
export function distanceToOff(side: Side, point: number): number {
  // Defensive: callers always pass 1..24, but guard anyway for clarity.
  if (!Number.isInteger(point) || point < 1 || point > 24) {
    return 0;
  }
  return side === 'white' ? point : 25 - point;
}

/** Pip count for the supplied side. */
export function pipCountFor(board: Board, side: Side): number {
  let total = 0;
  for (let i = 1; i <= 24; i++) {
    const p = board.points[i];
    if (!p || p.count === 0 || p.side !== side) continue;
    total += p.count * distanceToOff(side, i);
  }
  // Each checker on the bar contributes 25 pips (the standard
  // convention): traverse the full board back to the bear-off edge.
  total += board.bar[side] * 25;
  return total;
}

/** Pip counts for both sides at once. */
export interface PipCounts {
  readonly white: number;
  readonly black: number;
}

/** Pip counts for both sides. */
export function pipCounts(board: Board): PipCounts {
  return {
    white: pipCountFor(board, 'white'),
    black: pipCountFor(board, 'black'),
  };
}
