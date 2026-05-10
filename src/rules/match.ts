/**
 * Match-state module — Sprint 7.
 *
 * A backgammon "match" is a sequence of independent games whose
 * `GameResult.points` accumulate against a target score (PRD §3.1).
 * Whichever side first reaches the target wins the match; any
 * "overshoot" (e.g., a gammon worth 2 when only 1 was needed) is
 * harmless — the match simply ends.
 *
 * Architectural invariants (CLAUDE.md):
 *   - Pure module. No DOM, no React, no `localStorage`, no `window`.
 *   - No doubling-cube logic. The `cubeValue: 1` field is a Phase 2
 *     placeholder. ADR-0008 documents why we put the placeholder in
 *     now: the rest of the persistence schema and `applyGameResult`
 *     formula are written so a future cube doesn't churn the schema
 *     or the API.
 *
 * Public API:
 *   - {@link MatchScore} — `{ white, black }` running totals.
 *   - {@link MatchState} — `{ target, score, cubeValue }`. The full
 *     match-level state.
 *   - {@link newMatch} — fresh match with the supplied target.
 *   - {@link applyGameResult} — fold a finished `GameResult` into the
 *     running score.
 *   - {@link isMatchOver} — `score.white >= target || score.black >= target`.
 *   - {@link matchWinner} — the side that hit the target, or null.
 */

import type { Side } from './board';
import type { GameResult } from './win';

/** Per-side running point total in a match. */
export interface MatchScore {
  readonly white: number;
  readonly black: number;
}

/**
 * Phase 1 cube placeholder. Always literal `1` — by leaving it as a
 * literal type we'll get a type error if a Phase 2 patch tries to
 * widen it without bumping the schema version. See ADR-0008.
 */
export type CubeValue = 1;

/** Match-level state. */
export interface MatchState {
  /** Points required to win the match. >= 1. */
  readonly target: number;
  /** Running score for the match. */
  readonly score: MatchScore;
  /**
   * Doubling-cube multiplier. Phase 1 hard-codes this to 1; the field
   * exists so Phase 2 can extend without churning the persistence
   * schema or the `applyGameResult` formula.
   */
  readonly cubeValue: CubeValue;
}

/**
 * Build a fresh match state with the given target. The caller is
 * expected to validate `target >= 1`; we defensively floor / clamp
 * here so a caller that passes 0 or a non-integer doesn't produce a
 * nonsensical match (the score-comparison in {@link isMatchOver}
 * needs an integer target). A target of 0 collapses to 1.
 */
export function newMatch(target: number): MatchState {
  const safe = Number.isFinite(target) && target >= 1 ? Math.floor(target) : 1;
  return {
    target: safe,
    score: { white: 0, black: 0 },
    cubeValue: 1,
  };
}

/**
 * Apply a finished `GameResult` to the match.
 *
 * Awards `result.points * match.cubeValue` to `result.winner`. With
 * the Phase 1 `cubeValue: 1` invariant this is just `result.points`
 * — but the multiply is written explicitly so the formula doesn't
 * change in Phase 2 (when the cube actually gets values 2/4/8/...).
 *
 * Score overflow is intentional: if the winner already has 6/7 and a
 * gammon arrives, the new score is 8 — `isMatchOver` still reports
 * true, and `matchWinner` still names the right side. We do NOT clamp
 * the awarded points to `target - currentScore`. (Documented in
 * ADR-0008.)
 *
 * Idempotent on a finished match? Not quite — a caller that passes a
 * second `GameResult` after the match is over will keep adding points.
 * The `state/game.ts` reducer is responsible for not finishing another
 * game once the match has ended; this module does not enforce that.
 */
export function applyGameResult(match: MatchState, result: GameResult): MatchState {
  const award = result.points * match.cubeValue;
  if (result.winner === 'white') {
    return {
      ...match,
      score: { white: match.score.white + award, black: match.score.black },
    };
  }
  return {
    ...match,
    score: { white: match.score.white, black: match.score.black + award },
  };
}

/** True iff either side has reached or exceeded the match target. */
export function isMatchOver(match: MatchState): boolean {
  return match.score.white >= match.target || match.score.black >= match.target;
}

/**
 * The side that won the match, or `null` if the match is still in
 * progress. When both sides somehow exceed the target in the same
 * call (impossible under standard backgammon — only one side can win
 * a single game), we report whichever has the higher score; on a tie
 * we report `white` (deterministic). The reducer never produces this
 * input shape, so the tie behaviour is purely defensive.
 */
export function matchWinner(match: MatchState): Side | null {
  const w = match.score.white >= match.target;
  const b = match.score.black >= match.target;
  if (!w && !b) return null;
  if (w && !b) return 'white';
  if (b && !w) return 'black';
  // Both reached target — pick the higher score; ties go white.
  return match.score.white >= match.score.black ? 'white' : 'black';
}
