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

// =====================================================================
// Sprint 4 fixtures — hitting, dance, and full turn-play search.
// =====================================================================

/**
 * A position where white can hit a black blot.
 *
 * White has a single checker on point 8; black has a single checker
 * (a blot) on point 5. With a die of 3, white plays 8 -> 5 and the
 * black checker should be sent to the bar.
 */
export function BLOT_TO_HIT(): Board {
  let b = emptyBoard();
  b = placeChecker(b, 'white', 8);
  b = placeChecker(b, 'black', 5);
  return b;
}

/**
 * White is on the bar; black has a closed home board for a (3, 5)
 * roll: black owns ≥ 2 checkers on every white-entry point. White
 * cannot enter on either die — the turn is forfeit (dance).
 *
 * Concretely: white re-entry maps die `d` -> point `25 - d`. So a 3
 * lands on 22, a 5 on 20. Both must be blocked. We block all of
 * 19..24 to be airtight (covers any roll that might be tested).
 */
export function DANCE_CLOSED_BOARD(): Board {
  let b = emptyBoard();
  b = placeChecker(b, 'white', 'bar');
  for (const p of [19, 20, 21, 22, 23, 24] as PointIndex[]) {
    b = placeChecker(b, 'black', p);
    b = placeChecker(b, 'black', p);
  }
  return b;
}

/**
 * A position where both dice can be played in either order.
 *
 * White on point 13; everything else open. With dice (1, 3):
 * 13 -> 12, then 12 -> 9 (or 13 -> 10, then 10 -> 9). Either ordering
 * uses both dice.
 */
export function MUST_PLAY_BOTH_DICE(): Board {
  let b = emptyBoard();
  b = placeChecker(b, 'white', 13);
  return b;
}

/**
 * A position where exactly one of two dice is playable AND the forced
 * choice is the higher die — i.e. classic "must-play-higher".
 *
 * Layout: a single white checker sits on point 5; black has a wall on
 * point 3 (die 2 destination from 5). With a (2, 4) roll:
 *   - die 2: 5 -> 3 blocked.
 *   - die 4: 5 -> 1 legal.
 *   - After 5 -> 1, the remaining die 2 would carry off-board (bear-
 *     off is out of scope until Sprint 5), so no chain extends.
 *
 * Net result: max dice used = 1, only the higher die is consumable.
 * The forced-higher-die filter narrows the legal-turn-plays output to
 * exactly that one play.
 */
export function MUST_PLAY_HIGHER_DIE(): Board {
  let b = emptyBoard();
  b = placeChecker(b, 'white', 5);
  // Wall on point 3 — blocks die 2 from point 5.
  b = placeChecker(b, 'black', 3);
  b = placeChecker(b, 'black', 3);
  return b;
}

/**
 * A position+roll where doubles play exhausts all four uses.
 *
 * White has four checkers stacked on point 24. With a (3, 3) double,
 * each checker walks 24 -> 21, all four times — every die is
 * playable, no destination collisions matter (white owns all the
 * landing points).
 */
export function DOUBLES_FOUR_USES(): Board {
  let b = emptyBoard();
  for (let i = 0; i < 4; i++) {
    b = placeChecker(b, 'white', 24);
  }
  return b;
}

/**
 * A position where playing one die makes the other illegal.
 *
 * White has a single checker on point 5. Black has walls on points
 * 2 (die 3 blocked from start) and on point 1.
 *
 * Hmm — let's pick a cleaner build. We want: with dice (a, b),
 *   - playing `a` first leaves the second die unplayable, AND
 *   - playing `b` first also leaves the first unplayable, AND
 *   - so no turn-play can use both — but each die alone is playable
 *     individually. The forced-higher-die rule then kicks in.
 *
 * White checker on 5. With dice (3, 4):
 *   - die 3: 5 -> 2. legal if 2 is open.
 *   - die 4: 5 -> 1. legal if 1 is open.
 *   - Both 2 and 1 open: BUT after playing 3, the checker is on 2;
 *     die 4 from 2 -> -2 (off-board, bear-off out of scope until
 *     Sprint 5). After playing 4, checker on 1; die 3 from 1 -> -2.
 *     Either way only one die plays. With both dice individually
 *     playable, the higher die (4) must be played.
 *
 * NOTE (Sprint 5 update): now that bear-off is implemented, a die
 * value carrying a checker off the board is no longer dropped — but
 * this fixture doesn't put all 15 checkers in the home board, so
 * `canBearOff` is false and the bear-off generator returns nothing.
 * The original Sprint 4 reasoning therefore still holds.
 */
export function ONE_DIE_BLOCKS_THE_OTHER(): Board {
  let b = emptyBoard();
  b = placeChecker(b, 'white', 5);
  return b;
}

// =====================================================================
// Sprint 5 fixtures — bear-off and win conditions.
// =====================================================================

/**
 * White has all 15 of its checkers in the home board (points 1..6),
 * spread out so several distinct bear-off and within-home-board moves
 * are legal. No checkers on the bar; none borne off yet. Black has 15
 * checkers parked benignly far away (mid-board on point 13) — enough
 * to satisfy the 15-per-side invariant without tripping any home-board
 * occupancy logic.
 *
 * Layout (white only — black mirrored on point 13):
 *   - Point 1: 3 white checkers
 *   - Point 2: 3 white checkers
 *   - Point 3: 3 white checkers
 *   - Point 4: 2 white checkers
 *   - Point 5: 2 white checkers
 *   - Point 6: 2 white checkers
 *
 * Sum: 15 checkers in points 1..6.
 */
export function WHITE_READY_TO_BEAR_OFF(): Board {
  let b = emptyBoard();
  for (let i = 0; i < 3; i++) b = placeChecker(b, 'white', 1);
  for (let i = 0; i < 3; i++) b = placeChecker(b, 'white', 2);
  for (let i = 0; i < 3; i++) b = placeChecker(b, 'white', 3);
  for (let i = 0; i < 2; i++) b = placeChecker(b, 'white', 4);
  for (let i = 0; i < 2; i++) b = placeChecker(b, 'white', 5);
  for (let i = 0; i < 2; i++) b = placeChecker(b, 'white', 6);
  // Black checkers parked away from white's home (point 13 is a
  // standard "mid" parking spot). 15 black checkers stacked there —
  // tests don't care about black's exact distribution.
  for (let i = 0; i < 15; i++) b = placeChecker(b, 'black', 13);
  return b;
}

/**
 * White's only checker sits on point 3 (every other white checker has
 * been borne off). With a die of 5, the overshoot rule allows white to
 * bear that checker off — there's no higher home-board checker the die
 * was meant to bear off first.
 *
 * Used as the canonical overshoot fixture. Black's 15 sit on point 13
 * (out of the way).
 */
export function WHITE_BEAR_OFF_OVERSHOOT(): Board {
  let b = emptyBoard();
  b = placeChecker(b, 'white', 3);
  // 14 white already off.
  // We don't yet have a primitive for "bump off bucket" so build it
  // by placing on 'off' which uses placeChecker's off-bucket path.
  for (let i = 0; i < 14; i++) b = placeChecker(b, 'white', 'off');
  for (let i = 0; i < 15; i++) b = placeChecker(b, 'black', 13);
  return b;
}

/**
 * 14 of white's 15 checkers are already borne off; one remains on
 * point 1. With any white die (1..6), the 15th can bear off — exact-
 * match for die 1, overshoot for 2..6. After the move, white wins.
 *
 * Used by win-classification tests (and by the e2e final-bear-off
 * playthrough): pair this with a black layout that distinguishes
 * normal vs. gammon vs. backgammon at the winning moment.
 *
 * Black's 15 checkers default to a "normal-loss" layout: 1 already
 * borne off, 14 on point 24 (i.e. as far from home as possible).
 * Other fixtures specialise this for gammon/backgammon scenarios.
 */
export function WHITE_NEAR_WIN(): Board {
  let b = emptyBoard();
  b = placeChecker(b, 'white', 1);
  for (let i = 0; i < 14; i++) b = placeChecker(b, 'white', 'off');
  // Black: one off (so it's a normal win once white finishes), the
  // remaining 14 parked on point 24.
  b = placeChecker(b, 'black', 'off');
  for (let i = 0; i < 14; i++) b = placeChecker(b, 'black', 24);
  return b;
}

/**
 * Same as {@link WHITE_NEAR_WIN} but black has 0 borne off, and no
 * black checker on the bar OR in white's home board (1..6). Once
 * white bears off the last checker, the win classifies as a **gammon**
 * (2 points).
 *
 * Black's 15 sit on point 24 — out of white's home and not on the
 * bar.
 */
export function WHITE_GAMMON_SCENARIO(): Board {
  let b = emptyBoard();
  b = placeChecker(b, 'white', 1);
  for (let i = 0; i < 14; i++) b = placeChecker(b, 'white', 'off');
  // 0 off for black; all 15 on point 24.
  for (let i = 0; i < 15; i++) b = placeChecker(b, 'black', 24);
  return b;
}

/**
 * Black has 0 borne off AND has at least one checker still in white's
 * home board (point 4 in this fixture). Once white bears off the last
 * checker, the win classifies as a **backgammon** (3 points).
 *
 * Layout: white last checker on point 1 (poised to bear off); black
 * 1 checker on point 4 (white's home), 14 on point 24.
 */
export function WHITE_BACKGAMMON_SCENARIO(): Board {
  let b = emptyBoard();
  b = placeChecker(b, 'white', 1);
  for (let i = 0; i < 14; i++) b = placeChecker(b, 'white', 'off');
  // 0 off for black; one black in white's home (point 4), rest on 24.
  b = placeChecker(b, 'black', 4);
  for (let i = 0; i < 14; i++) b = placeChecker(b, 'black', 24);
  return b;
}

/**
 * Same as {@link WHITE_GAMMON_SCENARIO} but with one black checker on
 * the bar (i.e. on the bar counts as "in the winner's home board" for
 * backgammon classification per the standard rule).
 */
export function WHITE_BACKGAMMON_BAR_SCENARIO(): Board {
  let b = emptyBoard();
  b = placeChecker(b, 'white', 1);
  for (let i = 0; i < 14; i++) b = placeChecker(b, 'white', 'off');
  // One black on the bar; the rest on point 24.
  b = placeChecker(b, 'black', 'bar');
  for (let i = 0; i < 14; i++) b = placeChecker(b, 'black', 24);
  return b;
}

/**
 * Position where white has all 15 in the home board AND one of those
 * checkers is on the bar. `canBearOff` must return false because the
 * bar checker takes priority — bearing off is illegal until it has
 * been entered. Constructed by placing 14 in points 1..6 and 1 on the
 * bar.
 */
export function WHITE_HOME_WITH_BAR_CHECKER(): Board {
  let b = emptyBoard();
  // Distribute 14 in white's home.
  const layout: ReadonlyArray<readonly [PointIndex, number]> = [
    [1, 3],
    [2, 3],
    [3, 3],
    [4, 2],
    [5, 2],
    [6, 1],
  ];
  for (const [p, n] of layout) {
    for (let i = 0; i < n; i++) b = placeChecker(b, 'white', p);
  }
  b = placeChecker(b, 'white', 'bar');
  for (let i = 0; i < 15; i++) b = placeChecker(b, 'black', 13);
  return b;
}

/**
 * 14 white checkers are home and 1 is still in the outer board (point
 * 7). `canBearOff` must return false — the lone checker outside the
 * home prevents bearing off.
 */
export function WHITE_NEARLY_HOME(): Board {
  let b = emptyBoard();
  b = placeChecker(b, 'white', 7);
  // Distribute 14 across points 1..6.
  const layout: ReadonlyArray<readonly [PointIndex, number]> = [
    [1, 3],
    [2, 3],
    [3, 3],
    [4, 2],
    [5, 2],
    [6, 1],
  ];
  for (const [p, n] of layout) {
    for (let i = 0; i < n; i++) b = placeChecker(b, 'white', p);
  }
  for (let i = 0; i < 15; i++) b = placeChecker(b, 'black', 13);
  return b;
}

/**
 * Black-side mirror of {@link WHITE_READY_TO_BEAR_OFF}. All 15 of
 * black's checkers in points 19..24; white parked benignly on point
 * 12.
 */
export function BLACK_READY_TO_BEAR_OFF(): Board {
  let b = emptyBoard();
  for (let i = 0; i < 3; i++) b = placeChecker(b, 'black', 24);
  for (let i = 0; i < 3; i++) b = placeChecker(b, 'black', 23);
  for (let i = 0; i < 3; i++) b = placeChecker(b, 'black', 22);
  for (let i = 0; i < 2; i++) b = placeChecker(b, 'black', 21);
  for (let i = 0; i < 2; i++) b = placeChecker(b, 'black', 20);
  for (let i = 0; i < 2; i++) b = placeChecker(b, 'black', 19);
  for (let i = 0; i < 15; i++) b = placeChecker(b, 'white', 12);
  return b;
}
