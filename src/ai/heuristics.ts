/**
 * Shared evaluation primitives for AI strategies.
 *
 * Each function is pure: `(board, side) => number | boolean`. They are
 * the building blocks used by the three difficulty levels in
 * {@link `./beginner.ts`}, {@link `./intermediate.ts`}, and
 * {@link `./expert.ts`}.
 *
 * Architectural invariants (CLAUDE.md):
 *   - Pure module: no DOM, no React, no `localStorage`, no `window`.
 *   - These primitives read only the public {@link Board} shape from
 *     `../rules/board`; they do not import any RNG, any dice values,
 *     or any state-management code.
 *
 * Sign convention: positive scores favour `side`. {@link evaluatePosition}
 * is meant to be **maximised** by the strategy choosing for `side`.
 */

import type { Board, PointIndex, Side } from '../rules/board';

// ============================================================
// Direction / pip-distance utilities
// ============================================================

/**
 * Pip distance from a point to that side's bear-off bucket.
 *
 *   - White bears off from points 1..6, distance equals the point index.
 *   - Black bears off from points 19..24, distance equals `25 - point`.
 *
 * Bar entry costs the full 25 pips (a checker on the bar must come back
 * around the entire board) — checkers on the bar pay `25` pips each.
 */
function pipDistance(side: Side, point: PointIndex): number {
  return side === 'white' ? point : 25 - point;
}

// ============================================================
// Pip count
// ============================================================

/**
 * Total pip distance to bear off, summed across `side`'s checkers.
 *
 * - Each checker on a numbered point contributes `pipDistance(side, point)`.
 * - Each checker on the bar contributes 25 (full board, the maximum).
 * - Borne-off checkers contribute 0.
 *
 * Standard starting position (each side):
 *   - 2 on 24 / 1 (24 pips for white, 24 pips for black via 25 - 1)
 *   - 5 on 13 / 12 (13 pips for white, 13 pips for black via 25 - 12)
 *   - 3 on 8 / 17 (8 pips for white, 8 pips for black via 25 - 17)
 *   - 5 on 6 / 19 (6 pips for white, 6 pips for black via 25 - 19)
 *   = 2*24 + 5*13 + 3*8 + 5*6 = 48 + 65 + 24 + 30 = 167 pips per side.
 */
export function pipCount(board: Board, side: Side): number {
  let total = (board.bar[side] ?? 0) * 25;
  for (let i = 1; i <= 24; i++) {
    const p = board.points[i];
    if (p && p.side === side && p.count > 0) {
      total += p.count * pipDistance(side, i as PointIndex);
    }
  }
  return total;
}

// ============================================================
// Blots, points held, home-board points
// ============================================================

/** Count of points with exactly one of `side`'s checkers (a blot). */
export function blots(board: Board, side: Side): number {
  let n = 0;
  for (let i = 1; i <= 24; i++) {
    const p = board.points[i];
    if (p && p.side === side && p.count === 1) n++;
  }
  return n;
}

/** Count of points with two or more of `side`'s checkers (a "made" point). */
export function pointsHeld(board: Board, side: Side): number {
  let n = 0;
  for (let i = 1; i <= 24; i++) {
    const p = board.points[i];
    if (p && p.side === side && p.count >= 2) n++;
  }
  return n;
}

/**
 * Count of points held by `side` that lie within `side`'s own home
 * board. White's home is 1..6; black's home is 19..24. Held = ≥ 2
 * checkers of `side`.
 */
export function homeBoardPoints(board: Board, side: Side): number {
  const [lo, hi] = side === 'white' ? [1, 6] : [19, 24];
  let n = 0;
  for (let i = lo; i <= hi; i++) {
    const p = board.points[i];
    if (p && p.side === side && p.count >= 2) n++;
  }
  return n;
}

// ============================================================
// Prime detection
// ============================================================

/**
 * Length of the longest run of consecutive points held (≥ 2 checkers)
 * by `side`. A "prime" of length 6 means the opposing side cannot run
 * a checker through the wall on any single die.
 *
 * Search range is the full 24-point board so the heuristic catches
 * holding-game and blockade structures, not just home-board primes.
 */
export function primeLength(board: Board, side: Side): number {
  let best = 0;
  let run = 0;
  for (let i = 1; i <= 24; i++) {
    const p = board.points[i];
    if (p && p.side === side && p.count >= 2) {
      run++;
      if (run > best) best = run;
    } else {
      run = 0;
    }
  }
  return best;
}

// ============================================================
// Bar penalty
// ============================================================

/** Number of `side`'s checkers stranded on the bar. Returned as a positive count. */
export function barPenalty(board: Board, side: Side): number {
  return board.bar[side] ?? 0;
}

// ============================================================
// Key points
// ============================================================

/**
 * Absolute point indices that are unusually valuable to own.
 *
 *   - White's 5-point (index 5)   — the most valuable offensive point.
 *   - White's bar-point (index 7) — closes the 5/6/7 inner wall.
 *   - White's 20-point (index 20) — the "golden anchor" deep in black's
 *     outer board; both an escape staging area and a defensive anchor.
 *   - Black mirrors: 20 (5-point), 18 (bar), 5 (20-point / golden anchor).
 *
 * Note that index 5 appears in both lists and index 20 appears in both
 * lists — only one side can own a point at a time, so there is no
 * double-counting in the differential.
 */
const KEY_POINTS_WHITE: ReadonlyArray<PointIndex> = [5, 7, 20];
const KEY_POINTS_BLACK: ReadonlyArray<PointIndex> = [18, 20, 5];

/**
 * Count of key points (5-point, bar-point, 20-point) held by `side`.
 *
 * "Held" means ≥ 2 checkers of `side`. Range: 0..3.
 */
export function keyPoints(board: Board, side: Side): number {
  const keys = side === 'white' ? KEY_POINTS_WHITE : KEY_POINTS_BLACK;
  let n = 0;
  for (const i of keys) {
    const p = board.points[i];
    if (p && p.side === side && p.count >= 2) n++;
  }
  return n;
}

// ============================================================
// Back checkers
// ============================================================

/**
 * Count of `side`'s checkers on the deepest back point — index 24 for
 * white, index 1 for black. These are the starting back checkers that
 * must traverse the entire board; the longer they linger the more
 * vulnerable they become as the opponent's home board fills in.
 *
 * The 20-point anchor (white) / 5-point anchor (black) is rewarded
 * separately via {@link keyPoints}, so this penalty does not discourage
 * a healthy golden-anchor structure.
 */
export function backCheckers(board: Board, side: Side): number {
  const back: PointIndex = side === 'white' ? 24 : 1;
  const p = board.points[back];
  if (!p || p.side !== side) return 0;
  return p.count;
}

// ============================================================
// Race detection
// ============================================================

/**
 * True when the two sides have no further contact: every white checker
 * sits on a lower-numbered point than every black checker (and neither
 * side has a bar checker — bar implies contact).
 *
 * Once this is true, only pip count matters: it's a footrace to bear
 * off. Strategies use this signal to switch to a pure-pip evaluator
 * and turn off blot-exposure / point-making weights.
 */
export function racePosition(board: Board): boolean {
  if (board.bar.white > 0 || board.bar.black > 0) return false;
  // Find the lowest point holding a black checker and the highest
  // point holding a white checker. If `lowestBlack > highestWhite`,
  // the columns can't pass each other — race.
  let lowestBlack = 25; // sentinel above any real point
  let highestWhite = 0; // sentinel below any real point
  for (let i = 1; i <= 24; i++) {
    const p = board.points[i];
    if (!p || p.count === 0) continue;
    if (p.side === 'white') {
      if (i > highestWhite) highestWhite = i;
    } else if (p.side === 'black') {
      if (i < lowestBlack) lowestBlack = i;
    }
  }
  return lowestBlack > highestWhite;
}

// ============================================================
// Blot exposure
// ============================================================

/**
 * Pre-computed table of "ways to hit at distance d" for d in 1..24, in
 * units of dice-roll outcomes out of 36.
 *
 * Built from the standard 36 ordered (d1, d2) pairs. For each pair we
 * enumerate every distance reachable by playing one die, both dice in
 * sequence (where the first landing is open — but we don't have that
 * information at the table-build stage, so we treat all combinations
 * as available; this is the standard "naive" exposure approximation).
 *
 * For doubles `(d, d)` the player can play d, 2d, 3d, or 4d.
 *
 * Distances 1..6 are reachable by a single die; 1..24 are the full
 * possibility space (e.g. 24 with double-6: 6+6+6+6).
 *
 * We keep counts as the **number of ordered (d1,d2) outcomes** that
 * include the distance — the total number of outcomes is 36, so the
 * probability is `count / 36`. The naive sum across blots is an
 * upper-ish bound on the true hit probability (it ignores intermediate-
 * blocked points and the fact that one roll can only hit one blot).
 */
const HIT_COUNTS_PER_DISTANCE: ReadonlyArray<number> = (() => {
  const counts = Array.from({ length: 25 }, () => 0); // index 0 unused
  for (let d1 = 1; d1 <= 6; d1++) {
    for (let d2 = 1; d2 <= 6; d2++) {
      // Distinct distances reachable by this (d1, d2).
      const set = new Set<number>();
      set.add(d1);
      set.add(d2);
      set.add(d1 + d2);
      if (d1 === d2) {
        set.add(d1 + d2 + d1);
        set.add(d1 + d2 + d1 + d2);
      }
      for (const v of set) {
        if (v >= 1 && v <= 24) {
          counts[v] = (counts[v] ?? 0) + 1;
        }
      }
    }
  }
  return counts;
})();

/**
 * "Probability" (out of 36) that an opponent at the given distance can
 * hit. Returned as a count in `[0, 36]`.
 */
function hitCountForDistance(distance: number): number {
  if (distance < 1 || distance > 24) return 0;
  return HIT_COUNTS_PER_DISTANCE[distance] ?? 0;
}

/**
 * Sum of approximate hit-counts across `side`'s blots. Range:
 *   - 0 when `side` has no blots OR every blot is unreachable by the
 *     opponent's direction.
 *   - up to ~ N blots × 36 in pathological positions.
 *
 * For each blot we look at how many opposing checkers sit at a
 * direction-correct distance from it and sum the per-distance hit
 * counts. We approximate by:
 *
 *   1. For each blot, iterate over opposing checkers (including
 *      checkers on the bar — they enter at known points) and for each
 *      checker compute the distance from the checker's position to the
 *      blot in the opponent's direction-of-play.
 *   2. If at least one opposing checker can reach the blot at some
 *      distance d (1..24), accumulate `hitCountForDistance(d)`.
 *   3. Distinct-distance dedup: if two opposing checkers cover the same
 *      distance, we count that distance once per blot, not twice — a
 *      single opposing roll only hits once per blot.
 *
 * **Approximation**: we ignore intermediate-blocked points and the
 * standard "two-die paths must land somewhere midway open" rule. This
 * tends to overestimate exposure slightly. Documented in ADR-0007.
 */
export function blotExposure(board: Board, side: Side): number {
  const opp: Side = side === 'white' ? 'black' : 'white';
  // Direction the opponent moves: white -1 (high to low), black +1.
  const oppDir: -1 | 1 = opp === 'white' ? -1 : 1;
  let exposure = 0;
  for (let blotIdx = 1; blotIdx <= 24; blotIdx++) {
    const blot = board.points[blotIdx];
    if (!blot || blot.side !== side || blot.count !== 1) continue;
    // Distances at which any opposing checker sits behind the blot,
    // accumulated as a set so each distance contributes once.
    const distances = new Set<number>();
    // Bar entry distances: a checker on the opponent's bar enters at a
    // known starting point and from there has a direction-correct
    // distance to the blot.
    if (board.bar[opp] > 0) {
      // White-on-bar enters on `25 - die` -> point index in 19..24.
      // Black-on-bar enters on `die` -> 1..6. The pip distance from
      // bar to a point is `25 - point` for white and `point` for
      // black. From the blot's perspective:
      //   - opp = white: white moves 24 -> 1 toward blot. Distance to
      //     reach blot from bar = 25 - blotIdx (the bar is treated as
      //     point 25 for white).
      //   - opp = black: black moves 1 -> 24. Distance = blotIdx.
      const distFromBar = opp === 'white' ? 25 - blotIdx : blotIdx;
      if (distFromBar >= 1 && distFromBar <= 24) distances.add(distFromBar);
    }
    // Walk every opposing checker and compute (signed) distance to
    // the blot in the opponent's direction.
    for (let i = 1; i <= 24; i++) {
      if (i === blotIdx) continue;
      const p = board.points[i];
      if (!p || p.side !== opp || p.count === 0) continue;
      // Distance: blotIdx - i in opponent's direction.
      const signedDist = (blotIdx - i) * oppDir;
      if (signedDist >= 1 && signedDist <= 24) {
        distances.add(signedDist);
      }
    }
    for (const d of distances) {
      exposure += hitCountForDistance(d);
    }
  }
  return exposure;
}

// ============================================================
// Sprint 12 primitives — used by `EXPERT_PLUS_WEIGHTS`
// ============================================================

/**
 * Containment: reward for trapping opponent back-checkers behind `side`'s
 * longest prime. The metric is `(# opp checkers behind the furthest-back
 * point of side's longest prime) × primeLength(side)`. "Behind" is in the
 * opponent's direction of travel: opp must still pass that point to escape.
 *
 * Returns 0 when `side` has no prime (length < 2) — a single point is not
 * a containment structure.
 */
export function containment(board: Board, side: Side): number {
  const len = primeLength(board, side);
  if (len < 2) return 0;
  // Find the furthest-back endpoint of the LONGEST run held by `side`.
  // "Furthest-back" from `side`'s POV is the point opp must still pass
  // through — for white that's the highest index in the run; for black,
  // the lowest. Opp behind means opp on the side of that point that
  // hasn't yet reached it in opp's direction of travel.
  let bestLen = 0;
  let bestEnd: PointIndex | 0 = 0;
  let run = 0;
  let runStart: PointIndex | 0 = 0;
  for (let i = 1; i <= 24; i++) {
    const p = board.points[i];
    if (p && p.side === side && p.count >= 2) {
      if (run === 0) runStart = i as PointIndex;
      run++;
      if (run > bestLen) {
        bestLen = run;
        // The endpoint opp must still cross. White moves high→low so
        // opp (black) moves low→high; the "trap" point is the HIGH end
        // of the run for white, LOW end for black.
        bestEnd = side === 'white' ? (i as PointIndex) : runStart;
      }
    } else {
      run = 0;
    }
  }
  if (bestEnd === 0) return 0;

  const opp: Side = side === 'white' ? 'black' : 'white';
  // Opp is "behind" the prime endpoint = opp still has to pass through it.
  // White's prime traps black checkers with index < bestEnd (black moves
  // 1 -> 24, so a black checker at point < bestEnd hasn't crossed it).
  // Black's prime traps white checkers with index > bestEnd (white moves
  // 24 -> 1, so a white checker at point > bestEnd hasn't crossed it).
  let trapped = 0;
  for (let i = 1; i <= 24; i++) {
    const p = board.points[i];
    if (!p || p.side !== opp || p.count === 0) continue;
    if (side === 'white' && i < bestEnd) trapped += p.count;
    else if (side === 'black' && i > bestEnd) trapped += p.count;
  }
  return trapped * bestLen;
}

/**
 * Builders: count of `side`'s loose checkers (those anywhere on the board)
 * that lie within direct-die reach (1..6 pips, in `side`'s direction of
 * travel) of an unmade home-board point — i.e. a home-board point that
 * holds ≤ 1 of `side`'s checkers and is not blocked by ≥ 2 opposing
 * checkers. Higher counts indicate the position threatens to make new
 * inner points next turn.
 *
 * Approximation: we count the multiplicity (each builder counts once per
 * reachable open point it can build), which is the standard "builder
 * pressure" metric. Two builders at distance 3 from two different open
 * points contribute 4, not 2 — they both can land on either point.
 */
export function builders(board: Board, side: Side): number {
  const opp: Side = side === 'white' ? 'black' : 'white';
  const [lo, hi] = side === 'white' ? [1, 6] : [19, 24];
  // dir is "from builder's index toward the target": white moves high→low,
  // so builder at i, target at t requires i > t; black is i < t.
  let total = 0;
  for (let t = lo; t <= hi; t++) {
    const target = board.points[t];
    // Target is unmade if our count <= 1, AND not blocked by opp >= 2.
    const ownCount = target && target.side === side ? target.count : 0;
    const oppCount = target && target.side === opp ? target.count : 0;
    if (ownCount >= 2) continue; // already made
    if (oppCount >= 2) continue; // blocked
    for (let i = 1; i <= 24; i++) {
      if (i === t) continue;
      const p = board.points[i];
      if (!p || p.side !== side || p.count === 0) continue;
      const dist = side === 'white' ? i - t : t - i;
      if (dist >= 1 && dist <= 6) total += p.count;
    }
  }
  return total;
}

/**
 * Effective pip count — the Keith count variant.
 *
 * Standard {@link pipCount} understates bear-off cost because checkers
 * stacked on the 1-point or 2-point are "wasted pips" — a roll that could
 * carry them further is squandered. The Keith approximation adds:
 *
 *   - +2 per excess checker on the 1-point (above the first one)
 *   - +1 per excess checker on the 2-point (above the first two)
 *
 * Conservative variant (no other Keith adjustments) — chosen to keep the
 * formula deterministic and side-effect-free. Documented as the Keith
 * approximation in Sprint 12 §3.2.
 */
export function effectivePipCount(board: Board, side: Side): number {
  let total = pipCount(board, side);
  // 1-point and 2-point in side's home board.
  const onePoint: PointIndex = side === 'white' ? 1 : 24;
  const twoPoint: PointIndex = side === 'white' ? 2 : 23;
  const onP = board.points[onePoint];
  const twP = board.points[twoPoint];
  const onCount = onP && onP.side === side ? onP.count : 0;
  const twCount = twP && twP.side === side ? twP.count : 0;
  total += 2 * Math.max(0, onCount - 1);
  total += 1 * Math.max(0, twCount - 2);
  return total;
}

/**
 * Closeout proximity: `homeBoardPoints(side) + 0.5 × (# unmade home-board
 * points reachable by a direct die from some builder of side)`, capped at
 * 6 (a full closeout).
 *
 * "Reachable by a direct die" = at distance 1..6 in side's direction of
 * travel from some side-owned checker.
 */
export function closeoutProximity(board: Board, side: Side): number {
  const made = homeBoardPoints(board, side);
  const opp: Side = side === 'white' ? 'black' : 'white';
  const [lo, hi] = side === 'white' ? [1, 6] : [19, 24];
  let reachableUnmade = 0;
  for (let t = lo; t <= hi; t++) {
    const target = board.points[t];
    const ownCount = target && target.side === side ? target.count : 0;
    const oppCount = target && target.side === opp ? target.count : 0;
    if (ownCount >= 2) continue;
    if (oppCount >= 2) continue;
    // Is there a side-owned checker within 1..6 pips in side's direction?
    let found = false;
    for (let i = 1; i <= 24 && !found; i++) {
      if (i === t) continue;
      const p = board.points[i];
      if (!p || p.side !== side || p.count === 0) continue;
      const dist = side === 'white' ? i - t : t - i;
      if (dist >= 1 && dist <= 6) found = true;
    }
    if (found) reachableUnmade++;
  }
  const raw = made + 0.5 * reachableUnmade;
  return raw > 6 ? 6 : raw;
}

// ============================================================
// Composite evaluation
// ============================================================

/**
 * Linear-combination weights for {@link evaluatePosition}.
 *
 * All weights are signed scalars: positive entries reward `side`,
 * negative entries penalise it. The composite score is a sum of
 * `weight * feature(side) - weight * feature(opp)` per feature, so a
 * higher composite favours `side`.
 *
 * Race-mode weights are simpler (only `pip`). Strategies that switch
 * to race mode pass `useRaceWeights=true` to {@link evaluatePosition}.
 */
export interface EvaluationWeights {
  /** Penalty per pip the side still owes (so smaller pip count -> higher score). */
  readonly pip: number;
  /** Penalty per blot. Beginner sets this to 0 to leave checkers hanging. */
  readonly blot: number;
  /** Penalty per unit of blot-exposure (in 36ths). */
  readonly blotExposure: number;
  /** Reward per made point anywhere on the board. */
  readonly pointsHeld: number;
  /** Reward per made point inside the side's home board. */
  readonly homeBoardPoints: number;
  /** Reward per checker in the longest prime run. */
  readonly primeLength: number;
  /** Penalty per bar checker (large — bar is very bad). */
  readonly barPenalty: number;
  /** Reward per key point held (5-pt, bar-pt, 20-pt). 0 disables. */
  readonly keyPoints: number;
  /** Penalty per checker still on the deepest back point. 0 disables. */
  readonly backCheckers: number;
  /** Sprint 12: reward for containing opponent checkers behind a prime. */
  readonly containment?: number;
  /** Sprint 12: reward for builders within reach of open inner-board points. */
  readonly builders?: number;
  /** Sprint 12: Keith-count variant used in race mode when set (overrides `pip`). */
  readonly effectivePipCount?: number;
  /** Sprint 12: reward for proximity to a home-board closeout. */
  readonly closeoutProximity?: number;
}

/**
 * Default weights. Used by intermediate and expert; beginner uses a
 * variant with `blotExposure: 0` and `blot: 0` (see `./beginner.ts`).
 */
export const DEFAULT_WEIGHTS: EvaluationWeights = {
  pip: -1, // each pip you owe is -1
  blot: -3, // -3 per blot — small structural penalty
  blotExposure: -0.5, // -0.5 per 1/36 of hit chance
  pointsHeld: 4, // +4 per made point
  homeBoardPoints: 6, // +6 per home-board point (extra weight)
  primeLength: 5, // +5 per consecutive made point
  barPenalty: -25, // a checker on the bar is worth ~25 pips
  keyPoints: 2, // mild reward — intermediate notices but doesn't fight for them
  backCheckers: 0, // intermediate ignores back-checker escape pressure
};

/**
 * Expert weights: tighter blot weighting, more home-board emphasis,
 * adds key-point bonuses and a back-checker escape penalty. Tuned by
 * playtesting (see ADR-0019).
 */
export const EXPERT_WEIGHTS: EvaluationWeights = {
  pip: -1,
  blot: -3,
  blotExposure: -1.5, // expert respects blot exposure more
  pointsHeld: 4,
  homeBoardPoints: 8, // expert prioritises home points more
  primeLength: 6,
  barPenalty: -25,
  keyPoints: 5, // +5 per key point (5-pt, bar-pt, 20-pt) — fights for them
  backCheckers: -1.5, // -1.5 per checker still on the deepest back point
};

/**
 * Beginner weights: ignores blot exposure and blot count entirely.
 * Per PRD §3.2, the beginner "often leaves checkers hanging" — the way
 * we model that is by zeroing the blot-related penalties so the
 * evaluator never prefers a safer move on those grounds. Pip count
 * remains so the AI still moves forward.
 */
export const BEGINNER_WEIGHTS: EvaluationWeights = {
  pip: -1,
  blot: 0,
  blotExposure: 0,
  pointsHeld: 2,
  homeBoardPoints: 2,
  primeLength: 1,
  barPenalty: -25,
  keyPoints: 0,
  backCheckers: 0,
};

/**
 * Compute a scalar position score for `side` given the supplied weights.
 *
 * Higher is better for `side`. The formula is symmetric: each feature
 * is computed for both sides and the difference is what feeds the
 * composite — that way a move that reduces an opponent's pip count is
 * not artificially scored as good for `side`.
 *
 * Race mode: when {@link racePosition} is true, only `pip` matters.
 * The composite still includes `barPenalty` defensively (reaching race
 * mode while on the bar is impossible per the function's definition,
 * but harmless to include).
 */
export function evaluatePosition(
  board: Board,
  side: Side,
  weights: EvaluationWeights = DEFAULT_WEIGHTS
): number {
  const opp: Side = side === 'white' ? 'black' : 'white';

  if (racePosition(board)) {
    // Pure race: pip-count differential. Negative because pip is a debt.
    // If the caller supplied an `effectivePipCount` weight, use the Keith
    // variant instead — Sprint 12.
    if (weights.effectivePipCount) {
      return (
        weights.effectivePipCount * (effectivePipCount(board, side) - effectivePipCount(board, opp))
      );
    }
    return weights.pip * (pipCount(board, side) - pipCount(board, opp));
  }

  let score = 0;
  // pip differential
  score += weights.pip * (pipCount(board, side) - pipCount(board, opp));
  // blot count differential
  score += weights.blot * (blots(board, side) - blots(board, opp));
  // blot exposure differential
  score += weights.blotExposure * (blotExposure(board, side) - blotExposure(board, opp));
  // points held differential (positive)
  score += weights.pointsHeld * (pointsHeld(board, side) - pointsHeld(board, opp));
  // home-board points differential (positive)
  score += weights.homeBoardPoints * (homeBoardPoints(board, side) - homeBoardPoints(board, opp));
  // prime length differential (positive)
  score += weights.primeLength * (primeLength(board, side) - primeLength(board, opp));
  // bar penalty differential
  score += weights.barPenalty * (barPenalty(board, side) - barPenalty(board, opp));
  // key-point differential (positive — keyPoints weight is positive)
  score += weights.keyPoints * (keyPoints(board, side) - keyPoints(board, opp));
  // back-checker differential (backCheckers weight is negative)
  score += weights.backCheckers * (backCheckers(board, side) - backCheckers(board, opp));

  // Sprint 12 optional terms — skip the work entirely when the weight is
  // absent or zero (these are non-trivial to compute and the hot path
  // for non-expert-plus strategies must not pay the cost).
  if (weights.containment) {
    score += weights.containment * (containment(board, side) - containment(board, opp));
  }
  if (weights.builders) {
    score += weights.builders * (builders(board, side) - builders(board, opp));
  }
  if (weights.closeoutProximity) {
    score +=
      weights.closeoutProximity * (closeoutProximity(board, side) - closeoutProximity(board, opp));
  }

  return score;
}

// ============================================================
// Cube decision heuristic (ADR-0021 — Phase 2 cube slice 2)
// ============================================================

/**
 * Estimated probability that `side` wins the current game, in [0.05, 0.95].
 *
 * The signal is a logistic of the pip-count differential (pip_opp - pip_side)
 * with small structural adjustments for blot exposure and bar checkers.
 * It is **not** an equity calculator (we don't run any rollouts) — it's
 * a fast positional proxy good enough to drive cube decisions at the
 * three difficulty levels.
 *
 *   - Logistic scale `k = 15`: a +15 pip lead reads as ~73%, +30 as
 *     ~88%, equal pips as 50%. This matches racing-position equity
 *     reasonably well and degrades gracefully for contact positions.
 *   - Blot exposure differential subtracted at 0.005 per 1/36 of hit
 *     chance. With 30 36ths of differential exposure (a single very
 *     exposed blot) the chance shifts by ~0.15.
 *   - A bar checker for `side` subtracts another 0.05; for the opponent
 *     adds 0.05. Symmetric.
 *   - Always clamped to [0.05, 0.95] — even in lost positions there's
 *     residual chance of dice rescuing you; even in won positions an
 *     unlikely sequence of doubles can flip things.
 *
 * Pure proxy. Strategies turn it into cube decisions via per-difficulty
 * thresholds (see `beginner.ts` / `intermediate.ts` / `expert.ts`).
 */
export function cubeWinChance(board: Board, side: Side): number {
  const opp: Side = side === 'white' ? 'black' : 'white';
  const myPip = pipCount(board, side);
  const oppPip = pipCount(board, opp);
  const pipDiff = oppPip - myPip; // positive = `side` is ahead

  // Logistic: 1 / (1 + e^(-pipDiff / k)).
  const k = 15;
  const base = 1 / (1 + Math.exp(-pipDiff / k));

  // Structural adjustments. We use the differential so bidirectional
  // contact games (both sides exposed) wash out.
  const blotExpDiff = blotExposure(board, side) - blotExposure(board, opp);
  const barDiff = barPenalty(board, side) - barPenalty(board, opp);

  const adjusted = base - 0.005 * blotExpDiff - 0.05 * barDiff;
  return Math.max(0.05, Math.min(0.95, adjusted));
}
