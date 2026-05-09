/**
 * Named board positions reused across rules-engine tests.
 *
 * Sprint 3 lays the groundwork; Sprints 4-6 reuse and extend this
 * library for hit, dance, bear-off, and AI-property tests.
 *
 * Each fixture is a pure builder — call it to get a fresh `Board`
 * (immutable). Modifying the returned value does not affect other
 * tests.
 *
 * Direction convention (mirrors `src/rules/board.ts`):
 *   - White moves 24 -> 1 (bears off from points 1..6).
 *   - Black moves 1 -> 24 (bears off from points 19..24).
 *   - White re-enters from the bar onto `25 - die` (so a 1 -> 24).
 *   - Black re-enters from the bar onto `die`.
 */

import {
  type Board,
  type PointIndex,
  type Side,
  initialBoard,
  emptyBoard,
  placeChecker,
} from '../../src/rules/board';

/** Standard backgammon starting position. */
export function STARTING_POSITION(): Board {
  return initialBoard();
}

/**
 * Starting position but with one of white's checkers from point 24
 * relocated to the bar. Used to test bar-entry priority.
 */
export function WHITE_ON_BAR(): Board {
  const start = initialBoard();
  // Pull one off point 24, push to bar.
  const points = start.points.slice();
  const p24 = points[24]!;
  points[24] = { count: p24.count - 1, side: p24.side };
  return {
    points,
    bar: { white: start.bar.white + 1, black: start.bar.black },
    off: start.off,
  };
}

/**
 * White on the bar, black has built a *closed home board* — every one
 * of black's home-entry points (24, 23, 22, 21, 20, 19 from white's
 * perspective; i.e. white must enter onto 25 - die, which lands on
 * 19..24) is owned by ≥ 2 black checkers. White cannot enter on any
 * die. Sprint 3 reflects this as "no legal moves" (turn forfeit).
 */
export function BLOCKED_HOME_BOARD(): Board {
  let b = emptyBoard();
  // White on bar (1 checker).
  b = placeChecker(b, 'white', 'bar');
  // Build black home points 19..24 with two checkers each. The
  // remaining black checkers go somewhere benign (point 1).
  for (const p of [19, 20, 21, 22, 23, 24] as PointIndex[]) {
    b = placeChecker(b, 'black', p);
    b = placeChecker(b, 'black', p);
  }
  // Stash leftover black checkers (15 total - 12 in home = 3) on point 1.
  for (let i = 0; i < 3; i++) {
    b = placeChecker(b, 'black', 1);
  }
  // White's other 14 checkers can sit on point 13 (out of the way).
  for (let i = 0; i < 14; i++) {
    b = placeChecker(b, 'white', 13);
  }
  return b;
}

/**
 * Almost identical to {@link BLOCKED_HOME_BOARD} but point 24 is *open*
 * (no black checkers). Used to verify that one die enters and the
 * other (which targets a still-blocked point) is correctly rejected
 * as an entry.
 */
export function PARTIAL_HOME_BOARD_OPEN_24(): Board {
  let b = emptyBoard();
  b = placeChecker(b, 'white', 'bar');
  // 19, 20, 21, 22, 23 closed; 24 left open.
  for (const p of [19, 20, 21, 22, 23] as PointIndex[]) {
    b = placeChecker(b, 'black', p);
    b = placeChecker(b, 'black', p);
  }
  // Remaining black checkers parked on point 1 (5 left).
  for (let i = 0; i < 5; i++) {
    b = placeChecker(b, 'black', 1);
  }
  for (let i = 0; i < 14; i++) {
    b = placeChecker(b, 'white', 13);
  }
  return b;
}

/**
 * White has a single checker on point 24. Black has a wall on point 22
 * (≥ 2 black checkers) so a die of 2 cannot land there. This is used
 * to verify the "blocked point" rule.
 */
export function WHITE_24_BLOCKED_AT_22(): Board {
  let b = emptyBoard();
  b = placeChecker(b, 'white', 24);
  // Two black checkers on 22 -> blocked for white.
  b = placeChecker(b, 'black', 22);
  b = placeChecker(b, 'black', 22);
  return b;
}

/**
 * White has a single checker on point 24. Black has a *blot* (one
 * checker only) on point 22 — Sprint 3 allows landing there (Sprint 4
 * adds the actual hit semantics).
 */
export function WHITE_24_BLOT_AT_22(): Board {
  let b = emptyBoard();
  b = placeChecker(b, 'white', 24);
  b = placeChecker(b, 'black', 22);
  return b;
}

/**
 * A position where exactly one of two distinct dice can be played.
 *
 * White has one checker on point 5. Black has a wall (2 checkers) on
 * point 3. With a (2, 4) roll: a 2 takes white from 5 to 3 -> blocked.
 * A 4 would take white from 5 to 1 -> legal. So only the 4 is playable.
 */
export function FORCED_HIGHER_DIE_BUILDER(): Board {
  let b = emptyBoard();
  b = placeChecker(b, 'white', 5);
  b = placeChecker(b, 'black', 3);
  b = placeChecker(b, 'black', 3);
  return b;
}

/**
 * A simple "everyone has somewhere to go" position used as a counter-
 * example to the forced-higher-die fixture. White on points 24, 13,
 * 8, 6 (mirrors part of the starting position); both 1 and 4 are
 * legal from somewhere.
 */
export function OPEN_OUTFIELD(): Board {
  let b = emptyBoard();
  b = placeChecker(b, 'white', 24);
  b = placeChecker(b, 'white', 13);
  b = placeChecker(b, 'white', 8);
  b = placeChecker(b, 'white', 6);
  return b;
}

/**
 * Black's symmetric mirror used in direction-enforcement tests:
 * a black checker on point 1 with dice (3, 5) — black moves 1 -> 24,
 * so legal destinations are 4 (die 3) and 6 (die 5).
 */
export function BLACK_ON_LOW_POINT(): Board {
  let b = emptyBoard();
  b = placeChecker(b, 'black', 1);
  return b;
}

/** Alias for symmetric test helpers — `side` agnostic empty board. */
export function emptyFor(_side: Side): Board {
  return emptyBoard();
}
