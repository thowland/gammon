/**
 * Pure board model for Gammon.
 *
 * Sprint 2 scope: data shape + initial-position factory + low-level checker
 * placement helpers used by the state reducer. NO rule validation lives
 * here yet — Sprint 3 will add legal-move generation in `rules/moves.ts`.
 *
 * Invariants (CLAUDE.md):
 *   - Pure module: no DOM, no React, no localStorage, no `window`.
 *   - No imports from `react`, `react-dom`, or anything in `src/ui/`.
 */

/** The two players. White moves 24 -> 1; Black moves 1 -> 24. */
export type Side = 'white' | 'black';

/** Inclusive 1..24 board point index. */
export type PointIndex =
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16
  | 17
  | 18
  | 19
  | 20
  | 21
  | 22
  | 23
  | 24;

/**
 * Logical position identifiers used by the state reducer and UI.
 *
 * - 1..24: numbered points
 * - 'bar': checkers sent to the bar after being hit
 * - 'off': checkers borne off
 *
 * The bar and off-tray are per side, indexed via the `Bar`/`Off` records
 * on the `Board` rather than via a single shared count.
 */
export type Position = PointIndex | 'bar' | 'off';

/** A single point's occupants (count + owning side). Empty points use count = 0. */
export interface PointState {
  /** Number of checkers stacked on this point. */
  readonly count: number;
  /**
   * Owning side of the stack. `null` only when count === 0.
   *
   * A point may not legally hold checkers of both sides at once; the rules
   * engine (Sprint 3+) is responsible for hit-and-replace semantics. In
   * Sprint 2 the state reducer simply replaces ownership when count goes
   * 0 -> 1.
   */
  readonly side: Side | null;
}

/** Per-side bar / off counts, for fast lookup. */
export interface SideBucket {
  readonly white: number;
  readonly black: number;
}

/** Total board state: 24 numbered points (1-indexed) + bar + off, per side. */
export interface Board {
  /** Length-25 tuple. Index 0 is unused (1..24 are the points). */
  readonly points: readonly PointState[];
  /** Per-side count of checkers on the bar. */
  readonly bar: SideBucket;
  /** Per-side count of checkers borne off. */
  readonly off: SideBucket;
}

/** Total checkers per side in standard backgammon. */
export const CHECKERS_PER_SIDE = 15;

/** Range of legal numbered points. */
export const POINT_MIN: PointIndex = 1;
export const POINT_MAX: PointIndex = 24;

/** True when n is a usable point index (1..24). */
export function isPointIndex(n: number): n is PointIndex {
  return Number.isInteger(n) && n >= 1 && n <= 24;
}

/** True when p is a usable Position (1..24, 'bar', or 'off'). */
export function isPosition(p: unknown): p is Position {
  if (p === 'bar' || p === 'off') return true;
  return typeof p === 'number' && isPointIndex(p);
}

/**
 * Standard starting layout, expressed as `(point, side, count)` triples.
 *
 * Convention used here:
 *   - White plays from high points to low (24 -> 1, bears off from 1..6).
 *   - Black plays from low points to high (1 -> 24, bears off from 19..24).
 *
 * White's two checkers sit on point 24, five on 13, three on 8, five on 6.
 * Black mirrors across the centre line: 2 on 1, 5 on 12, 3 on 17, 5 on 19.
 */
const STARTING_LAYOUT: ReadonlyArray<readonly [PointIndex, Side, number]> = [
  [24, 'white', 2],
  [13, 'white', 5],
  [8, 'white', 3],
  [6, 'white', 5],
  [1, 'black', 2],
  [12, 'black', 5],
  [17, 'black', 3],
  [19, 'black', 5],
];

const EMPTY_POINT: PointState = { count: 0, side: null };

/** Construct an empty board (no checkers anywhere). Useful for tests. */
export function emptyBoard(): Board {
  // Length 25 so indices 1..24 are the points; index 0 is a sentinel slot.
  const points = Array.from({ length: 25 }, () => EMPTY_POINT);
  return {
    points,
    bar: { white: 0, black: 0 },
    off: { white: 0, black: 0 },
  };
}

/**
 * Construct a fresh board in the standard backgammon starting position.
 */
export function initialBoard(): Board {
  const points: PointState[] = Array.from({ length: 25 }, () => EMPTY_POINT);
  for (const [pt, side, count] of STARTING_LAYOUT) {
    points[pt] = { count, side };
  }
  return {
    points,
    bar: { white: 0, black: 0 },
    off: { white: 0, black: 0 },
  };
}

/** Read the occupants of a numbered point. Throws on out-of-range index. */
export function getPoint(board: Board, point: PointIndex): PointState {
  if (!isPointIndex(point)) {
    throw new RangeError(`getPoint: ${point} is not a valid point index`);
  }
  // noUncheckedIndexedAccess: defend against gaps even though we always
  // build a length-25 array.
  const p = board.points[point];
  if (!p) throw new Error(`getPoint: missing point at index ${point}`);
  return p;
}

/** Total checkers currently belonging to a side, summed across the board. */
export function checkerCount(board: Board, side: Side): number {
  let total =
    side === 'white' ? board.bar.white + board.off.white : board.bar.black + board.off.black;
  for (let i = 1 as number; i <= 24; i++) {
    const p = board.points[i];
    if (p && p.side === side) total += p.count;
  }
  return total;
}

/**
 * Place one checker of `side` on `position`, returning a new board.
 *
 * No legality check; this is the Sprint 2 "any move allowed" primitive.
 * If the destination is a numbered point that already holds opposing
 * checkers, ownership is replaced (Sprint 3 will turn this into a "hit").
 */
export function placeChecker(board: Board, side: Side, position: Position): Board {
  if (position === 'bar') {
    return {
      ...board,
      bar: bumpBucket(board.bar, side, +1),
    };
  }
  if (position === 'off') {
    return {
      ...board,
      off: bumpBucket(board.off, side, +1),
    };
  }
  if (!isPointIndex(position)) {
    throw new RangeError(`placeChecker: ${String(position)} is not a valid position`);
  }
  return {
    ...board,
    points: writePoint(board.points, position, addToPoint(getPoint(board, position), side)),
  };
}

/**
 * Remove one checker of `side` from `position`, returning a new board.
 *
 * Throws if there is nothing to remove (empty stack, or a stack owned by
 * the opposite side). The state reducer is expected to source-check
 * before calling.
 */
export function removeChecker(board: Board, side: Side, position: Position): Board {
  if (position === 'bar') {
    if (board.bar[side] <= 0) {
      throw new RangeError(`removeChecker: no ${side} checkers on the bar`);
    }
    return { ...board, bar: bumpBucket(board.bar, side, -1) };
  }
  if (position === 'off') {
    if (board.off[side] <= 0) {
      throw new RangeError(`removeChecker: no ${side} checkers borne off`);
    }
    return { ...board, off: bumpBucket(board.off, side, -1) };
  }
  if (!isPointIndex(position)) {
    throw new RangeError(`removeChecker: ${String(position)} is not a valid position`);
  }
  const p = getPoint(board, position);
  if (p.count <= 0 || p.side !== side) {
    throw new RangeError(
      `removeChecker: no ${side} checkers on point ${position} (have ${p.count} of ${String(p.side)})`
    );
  }
  return {
    ...board,
    points: writePoint(board.points, position, removeFromPoint(p)),
  };
}

/**
 * "Pick up one checker from `from`, drop one on `to`."
 *
 * In Sprint 2 the source must hold at least one checker of the moving
 * side, and that's it. Destination is unconditional — any move on the
 * board is allowed per Sprint 2 scope.
 */
export function moveOneChecker(board: Board, side: Side, from: Position, to: Position): Board {
  return placeChecker(removeChecker(board, side, from), side, to);
}

// --- internal helpers -------------------------------------------------

function bumpBucket(bucket: SideBucket, side: Side, delta: number): SideBucket {
  return side === 'white'
    ? { white: bucket.white + delta, black: bucket.black }
    : { white: bucket.white, black: bucket.black + delta };
}

function writePoint(
  points: readonly PointState[],
  index: PointIndex,
  next: PointState
): readonly PointState[] {
  const copy = points.slice();
  copy[index] = next;
  return copy;
}

function addToPoint(current: PointState, side: Side): PointState {
  // If the point is empty or already owned by `side`, just bump the count.
  if (current.count === 0 || current.side === side) {
    return { count: current.count + 1, side };
  }
  // Sprint 2 simplification: replace opposing single checker. Sprint 3
  // will route this through proper "hit -> bar" semantics.
  return { count: 1, side };
}

function removeFromPoint(current: PointState): PointState {
  if (current.count <= 1) return EMPTY_POINT;
  return { count: current.count - 1, side: current.side };
}
