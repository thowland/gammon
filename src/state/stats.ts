/**
 * Local stats — Sprint 8.
 *
 * Tracks per-difficulty totals across all games the human plays on
 * this device. Persisted alongside `GameState` and surfaced read-only
 * in the settings panel (with a "Reset Stats" button).
 *
 * Stored shape:
 *   - `gamesPlayed`: total games finished against this difficulty.
 *   - `gamesWon`: subset of `gamesPlayed` where the human took the
 *     point(s).
 *   - `pointsForHuman` / `pointsForAI`: cumulative `GameResult.points`
 *     awarded across all finished games.
 *
 * Architectural invariants (CLAUDE.md):
 *   - Pure module: no DOM, no React, no `localStorage`, no `window`.
 */

import type { Side } from '../rules/board';
import type { GameResult } from '../rules/win';
import type { AIStrategyId } from '../ai/strategy';

/** Stat counters for a single difficulty bucket. */
export interface DifficultyStats {
  readonly gamesPlayed: number;
  readonly gamesWon: number;
  readonly pointsForHuman: number;
  readonly pointsForAI: number;
}

/** Per-difficulty stats object. */
export type Stats = Readonly<Record<AIStrategyId, DifficultyStats>>;

/** Empty stats — used on first run and after Reset Stats. */
export function emptyStats(): Stats {
  return {
    beginner: zeroBucket(),
    intermediate: zeroBucket(),
    expert: zeroBucket(),
    'expert-plus': zeroBucket(),
  };
}

function zeroBucket(): DifficultyStats {
  return {
    gamesPlayed: 0,
    gamesWon: 0,
    pointsForHuman: 0,
    pointsForAI: 0,
  };
}

/**
 * Apply one finished `GameResult` (with the human's side and the
 * difficulty the game was played at) to a `Stats` snapshot, returning
 * the new totals.
 *
 * `humanSide` is the `state.humanSide` at the time the game ended;
 * `result.winner === humanSide` distinguishes a won game from a lost
 * one.
 */
export function applyGameResultToStats(
  stats: Stats,
  result: GameResult,
  humanSide: Side,
  difficulty: AIStrategyId
): Stats {
  const bucket = stats[difficulty];
  const humanWon = result.winner === humanSide;
  const next: DifficultyStats = {
    gamesPlayed: bucket.gamesPlayed + 1,
    gamesWon: bucket.gamesWon + (humanWon ? 1 : 0),
    pointsForHuman: bucket.pointsForHuman + (humanWon ? result.points : 0),
    pointsForAI: bucket.pointsForAI + (humanWon ? 0 : result.points),
  };
  return {
    ...stats,
    [difficulty]: next,
  };
}

/** Lightweight runtime shape check for a deserialised `Stats` blob. */
export function isStats(v: unknown): v is Stats {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  for (const k of ['beginner', 'intermediate', 'expert', 'expert-plus'] as const) {
    if (!isBucket(o[k])) return false;
  }
  return true;
}

function isBucket(v: unknown): v is DifficultyStats {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.gamesPlayed === 'number' &&
    typeof o.gamesWon === 'number' &&
    typeof o.pointsForHuman === 'number' &&
    typeof o.pointsForAI === 'number'
  );
}
