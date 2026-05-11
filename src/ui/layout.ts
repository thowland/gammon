/**
 * Pure layout helpers for the SVG board.
 *
 * Lives in `src/ui/` (not `src/rules/`) because it's a presentation
 * concern: where on the SVG canvas a given point sits, where checkers
 * stack, etc. Importing this from a pure module would be wrong.
 */

import type { PointIndex, Position } from '../rules/board';

/** SVG canvas geometry. Sprint 9 left these alone (no schema change to
 *  existing layout) and instead added a wooden frame *outside* the
 *  playing field, controlled by FRAME_WIDTH below. */
export const BOARD_WIDTH = 900;
export const BOARD_HEIGHT = 600;

/**
 * Width of the decorative wooden frame drawn just inside the SVG
 * viewBox. The frame is purely decorative — points / checkers /
 * dice positions don't reference it. Sprint 9.
 */
export const FRAME_WIDTH = 8;

/** Width of the central bar (between the two halves). */
export const BAR_WIDTH = 60;

/** Width of each off-tray (left of, and right of, the playing field). */
export const OFF_TRAY_WIDTH = 60;

/** Width of one point (12 points across each row, plus bar in the middle). */
export const POINT_WIDTH = (BOARD_WIDTH - BAR_WIDTH - OFF_TRAY_WIDTH * 2) / 12;

/** Vertical extent of one row of triangles. */
export const POINT_HEIGHT = (BOARD_HEIGHT - 40) / 2;

/** Diameter of a checker (slightly less than POINT_WIDTH for visual padding). */
export const CHECKER_RADIUS = Math.floor(POINT_WIDTH / 2) - 4;

/** Margin above/below the playing field reserved for labels. */
export const TOP_MARGIN = 20;
export const BOTTOM_MARGIN = 20;

/**
 * Visible cap for stacked checkers — stacks taller than this render
 * the bottom `STACK_VISIBLE_CAP` discs and a "+N" overflow label.
 * Mirrored in `CheckersLayer.tsx`'s `visibleAt` (slot.stackIndex < 5)
 * and `StackCountLabels.tsx`. The stack-y helpers below clamp at this
 * cap so over-cap slots park BEHIND the visible top instead of
 * floating off into space — see ADR-0015 §5 and the 2026-05-11
 * over-cap animation polish.
 */
export const STACK_VISIBLE_CAP = 5;

/**
 * Clamp a stack index to the visible cap so over-cap slots share
 * coordinates with the topmost visible checker. They render with
 * opacity 0 (CheckersLayer hides them), so the visual effect is "they
 * sit behind the visible top." When one of them moves out of the
 * stack, its source coords are right behind the visible cap instead
 * of off in the middle of the board, so the slide animation looks
 * like a checker peeling off the top of the stack.
 */
function clampStack(stackIndex: number): number {
  return stackIndex < STACK_VISIBLE_CAP ? stackIndex : STACK_VISIBLE_CAP - 1;
}

/** Result of {@link pointGeometry}: where to draw a point's triangle and stack. */
export interface PointGeometry {
  /** Top-left x of the point's column. */
  readonly x: number;
  /** True iff the point's triangle points downward (top row). */
  readonly pointsDown: boolean;
  /** y-coordinate of the triangle's wide base. */
  readonly baseY: number;
  /** y-coordinate of the triangle's tip. */
  readonly tipY: number;
  /** Centre x of the column (where checkers stack). */
  readonly centerX: number;
}

/**
 * Where on the canvas does numbered point `n` live?
 *
 * Layout (board viewed from white's perspective, white moves 24 -> 1):
 *
 *      13 14 15 16 17 18 | 19 20 21 22 23 24      <- top row, tips down
 *                        |
 *                        | bar
 *                        |
 *      12 11 10  9  8  7 |  6  5  4  3  2  1      <- bottom row, tips up
 *
 *  - Off-tray on the right (white's bear-off) and left (black's bear-off).
 *  - White's home board: points 1..6 (bottom-right quadrant).
 */
export function pointGeometry(n: PointIndex): PointGeometry {
  const isTopRow = n >= 13;
  // Column index 0..11, left-to-right within the row.
  let col: number;
  // Quadrant ordering: bottom-right is 1..6, bottom-left is 7..12,
  // top-left is 13..18, top-right is 19..24.
  if (n >= 1 && n <= 6) {
    // bottom-right: 1 is rightmost
    col = 11 - (n - 1); // n=1 -> col 11, n=6 -> col 6
  } else if (n >= 7 && n <= 12) {
    // bottom-left: 7 is rightmost-of-left-half (col 5)
    col = 11 - (n - 1) + 0; // n=7 -> col 5, n=12 -> col 0
  } else if (n >= 13 && n <= 18) {
    // top-left: 13 is leftmost (col 0)
    col = n - 13; // n=13 -> col 0, n=18 -> col 5
  } else {
    // top-right: 19..24, 19 is leftmost-of-right-half (col 6)
    col = n - 13; // n=19 -> col 6, n=24 -> col 11
  }
  const x = OFF_TRAY_WIDTH + col * POINT_WIDTH + (col >= 6 ? BAR_WIDTH : 0);
  const centerX = x + POINT_WIDTH / 2;
  const baseY = isTopRow ? TOP_MARGIN : BOARD_HEIGHT - BOTTOM_MARGIN;
  const tipY = isTopRow ? TOP_MARGIN + POINT_HEIGHT : BOARD_HEIGHT - BOTTOM_MARGIN - POINT_HEIGHT;
  return {
    x,
    pointsDown: isTopRow,
    baseY,
    tipY,
    centerX,
  };
}

/**
 * Y-coordinate of the centre of the i-th checker stacked on point `n`,
 * counting from the wide-base end. i = 0 is the bottom checker.
 *
 * Over-cap stack indices (>= STACK_VISIBLE_CAP) clamp to the topmost
 * visible position so invisible slots park behind the visible top
 * instead of floating off-stack — see ADR-0015 §5 and `clampStack`.
 */
export function checkerStackY(n: PointIndex, stackIndex: number): number {
  const geom = pointGeometry(n);
  const step = CHECKER_RADIUS * 2;
  const i = clampStack(stackIndex);
  return geom.pointsDown
    ? geom.baseY + CHECKER_RADIUS + i * step
    : geom.baseY - CHECKER_RADIUS - i * step;
}

/** Centre of the bar zone (per side), used for stacking bar checkers. */
export function barCenter(): {
  readonly x: number;
  readonly topY: number;
  readonly bottomY: number;
} {
  const x = OFF_TRAY_WIDTH + 6 * POINT_WIDTH + BAR_WIDTH / 2;
  return {
    x,
    topY: TOP_MARGIN + POINT_HEIGHT / 2,
    bottomY: BOARD_HEIGHT - BOTTOM_MARGIN - POINT_HEIGHT / 2,
  };
}

/** Y of the i-th checker on the bar for a given side. */
export function barStackY(side: 'white' | 'black', stackIndex: number): number {
  // White checkers sent to the bar appear in the bottom half (white's
  // direction is 24 -> 1 -> bar -> 24's home), black in the top half.
  // For Sprint 2 we just put them in distinct halves so they don't overlap.
  // Over-cap clamping (see clampStack) keeps invisible bar slots stacked
  // behind the visible top instead of marching off the bar tray.
  const center = barCenter();
  const step = CHECKER_RADIUS * 2;
  const i = clampStack(stackIndex);
  if (side === 'white') {
    return center.bottomY - i * step;
  }
  return center.topY + i * step;
}

/** Geometry for the off-tray (a vertical column outside the playing field). */
export function offTrayGeometry(side: 'white' | 'black'): {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly centerX: number;
} {
  // White bears off to the right, black to the left.
  const x = side === 'white' ? BOARD_WIDTH - OFF_TRAY_WIDTH : 0;
  return {
    x,
    y: TOP_MARGIN,
    width: OFF_TRAY_WIDTH,
    height: BOARD_HEIGHT - TOP_MARGIN - BOTTOM_MARGIN,
    centerX: x + OFF_TRAY_WIDTH / 2,
  };
}

/** Y of the i-th checker borne off for a given side (stacked from the top). */
export function offStackY(side: 'white' | 'black', stackIndex: number): number {
  const tray = offTrayGeometry(side);
  // Half-height bands so 15 fit easily.
  const step = CHECKER_RADIUS;
  // Clamp at the visible cap so over-cap off-tray slots park behind
  // the visible top — same rationale as `checkerStackY` /
  // `barStackY`. The "+N" overflow label in StackCountLabels picks
  // up the over-cap count.
  const i = clampStack(stackIndex);
  return tray.y + CHECKER_RADIUS + i * step;
}

/** Test-id string used by component and e2e tests to find a position. */
export function positionTestId(position: Position): string {
  return `position-${String(position)}`;
}

/**
 * Centre coordinates of the slot at `(position, stackIndex)` for the
 * given `side`. Used by the flat checker overlay (ADR-0015) so each
 * `<g class="gammon-checker">` is positioned via a single `transform`
 * attribute that CSS transitions interpolate when the slot's position
 * changes.
 *
 * The mapping mirrors the per-position helpers above (`checkerStackY`,
 * `barStackY`, `offStackY`, `barCenter`, `offTrayGeometry`,
 * `pointGeometry`) so the visual layout is unchanged from the
 * pre-refactor render path — only the layering moved.
 */
export function slotCoordinates(
  position: Position,
  stackIndex: number,
  side: 'white' | 'black'
): { readonly x: number; readonly y: number } {
  if (position === 'bar') {
    const center = barCenter();
    return { x: center.x, y: barStackY(side, stackIndex) };
  }
  if (position === 'off') {
    const tray = offTrayGeometry(side);
    return { x: tray.centerX, y: offStackY(side, stackIndex) };
  }
  const geom = pointGeometry(position);
  return { x: geom.centerX, y: checkerStackY(position, stackIndex) };
}
