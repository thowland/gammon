/**
 * Tuneable configuration surface for {@link `./expertPlus.ts`}.
 *
 * Centralising the knobs here (per Sprint 12 §3.3a) keeps future
 * self-play tuning sprints mechanical: a script can import + override
 * these constants without touching the strategy code.
 *
 * Architectural invariants (CLAUDE.md):
 *   - Pure module: no DOM, no React, no `localStorage`, no `window`.
 */

import type { EvaluationWeights } from './heuristics';

/** Root-ply: how many top static-scored candidates survive to expectimax expansion. */
export const SEARCH_BREADTH = 8;

/**
 * Opponent-ply: how many of the opponent's top static-scored replies to consider
 * when picking their worst-for-us response. `Infinity` = no pruning (consider all).
 * Lower this only if the perf benchmark forces it; opponent pruning is a strength
 * regression risk.
 */
export const OPPONENT_BREADTH = Infinity;

/** Per-turn wall-clock budget the perf benchmark gates against. */
export const TIME_BUDGET_MS = 1000;
/** 95th-percentile soft ceiling for the perf benchmark. */
export const TIME_BUDGET_P95_MS = 1500;

/** Cube: offer when win chance is at least this AND the worst-roll adjusted chance stays at or above OFFER_MIN_WORST_ROLL. */
export const OFFER_LOW = 0.58;
/** Cube: "too good to double" upper bound — above this, play on for the gammon. */
export const OFFER_HIGH = 0.78;
/** Cube: floor on the worst-roll-adjusted win chance for offering. */
export const OFFER_MIN_WORST_ROLL = 0.5;
/** Cube: accept any double at or above this win chance. */
export const TAKE_POINT = 0.2;

/** Static-evaluation weights used by both root scoring and depth-1 evaluation. */
export const EXPERT_PLUS_WEIGHTS: EvaluationWeights = {
  pip: -1,
  blot: -3,
  blotExposure: -1.8,
  pointsHeld: 4,
  homeBoardPoints: 9,
  primeLength: 7,
  // barPenalty bumped from -25 to -40 (2026-06-07). The aggressive-jerk
  // diagnostic engine (examples/strategies/aggressive-jerk.ts) beat
  // baseline expert-plus 68-32 over 100 matches simply by forcing hits
  // whenever a hit was legal. That gap meant expert-plus was under-
  // valuing hit-tempo: the +25 swing from "opponent goes to bar" was
  // being outweighed by the own-blot cost more often than it should
  // have been. Bumping to -40 widens the hit reward (each opposing
  // bar checker now contributes +40 to the score differential) without
  // touching own-blot penalties — so the trade tilts toward taking
  // more hits, but the engine still respects the cost of leaving
  // its own blots exposed.
  barPenalty: -40,
  keyPoints: 6,
  backCheckers: -2,
  // New optional terms (default to 0 in other presets):
  containment: 2,
  builders: 1.5,
  effectivePipCount: -1, // applied in race mode instead of `pip`
  closeoutProximity: 4,
};
