/**
 * Match-state module.
 *
 * A backgammon "match" is a sequence of independent games whose
 * `GameResult.points` accumulate against a target score (PRD §3.1).
 * Whichever side first reaches the target wins the match; any
 * "overshoot" (e.g., a gammon worth 2 when only 1 was needed) is
 * harmless — the match simply ends.
 *
 * The doubling cube (PRD §3.10, ADR-0020) lives here too:
 *   - `cubeValue` — current stake multiplier (1/2/4/.../64).
 *   - `cubeOwner` — `'center'` until the first accepted double, then
 *     the side that owns exclusive doubling rights.
 *   - `pendingOffer` — set when a side has offered a double and is
 *     waiting for the opponent's Take/Drop response.
 *   - `isCrawfordGame` / `postCrawford` — Crawford-rule tracking. The
 *     game played immediately after a side reaches target-1 is the
 *     Crawford game (no doubling). Subsequent games are post-Crawford
 *     (doubling permitted again).
 *
 * Architectural invariants (CLAUDE.md):
 *   - Pure module. No DOM, no React, no `localStorage`, no `window`.
 *
 * Public API:
 *   - {@link MatchScore} — `{ white, black }` running totals.
 *   - {@link MatchState} — full match-level state.
 *   - {@link newMatch} — fresh match with the supplied target.
 *   - {@link applyGameResult} — fold a finished `GameResult` into the
 *     running score and roll over Crawford tracking.
 *   - {@link isMatchOver} / {@link matchWinner}.
 *   - Cube helpers: {@link canOfferDouble}, {@link offerDouble},
 *     {@link acceptDouble}, {@link dropDouble}, {@link nextCubeValue}.
 */

import type { Side } from './board';
import type { GameResult } from './win';

/** Per-side running point total in a match. */
export interface MatchScore {
  readonly white: number;
  readonly black: number;
}

/**
 * Valid cube values. The cube starts at 1 (center) and doubles each
 * time it is turned, up to 64 (standard tournament ceiling).
 */
export type CubeValue = 1 | 2 | 4 | 8 | 16 | 32 | 64;

/** Cube owner — `'center'` before the first accepted double, else a Side. */
export type CubeOwner = 'center' | Side;

/** A pending double offer awaiting Take/Drop response. */
export interface CubeOffer {
  /** The side that offered the double. */
  readonly offeredBy: Side;
  /** The cube value if the offer is accepted (always `nextCubeValue(current)`). */
  readonly proposedValue: CubeValue;
}

/** Match-level state. */
export interface MatchState {
  /** Points required to win the match. >= 1. */
  readonly target: number;
  /** Running score for the match. */
  readonly score: MatchScore;
  /** Current cube stake multiplier. */
  readonly cubeValue: CubeValue;
  /** Who owns the cube (and may therefore offer a double). */
  readonly cubeOwner: CubeOwner;
  /** A pending double awaiting response, or null. */
  readonly pendingOffer: CubeOffer | null;
  /** True iff the current game is the Crawford game (doubling forbidden). */
  readonly isCrawfordGame: boolean;
  /** True once the Crawford game has been played — doubling re-enabled. */
  readonly postCrawford: boolean;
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
    cubeOwner: 'center',
    pendingOffer: null,
    isCrawfordGame: false,
    postCrawford: false,
  };
}

/**
 * Apply a finished `GameResult` to the match.
 *
 * Awards `result.points * match.cubeValue` to `result.winner`. The
 * multiply by `cubeValue` is what makes the cube actually pay off:
 * with cube at 2, a gammon (2 base points) is worth 4 match points.
 *
 * Score overflow is intentional: if the winner already has 6/7 and a
 * gammon arrives, the new score is 8 — `isMatchOver` still reports
 * true, and `matchWinner` still names the right side.
 *
 * Cube and Crawford fields are NOT reset here — they belong to the
 * current game's stake. The reducer's `NewGame` action calls
 * {@link nextMatchForNewGame} to roll Crawford state forward and
 * reset the cube for the next game.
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

/**
 * Roll the match forward to the next game's starting cube/Crawford
 * state, preserving score and target. Called by the reducer's
 * `NewGame` action when the match is still in progress.
 *
 * Crawford transition:
 *   - If the previous game was the Crawford game, the next game is
 *     post-Crawford (doubling permitted again).
 *   - Else if either side is now at target-1 and the match is not yet
 *     post-Crawford, the next game is the Crawford game.
 *   - Otherwise: normal (doubling permitted iff cube is enabled).
 */
export function nextMatchForNewGame(match: MatchState): MatchState {
  const wasCrawford = match.isCrawfordGame;
  const nextPostCrawford = match.postCrawford || wasCrawford;
  const triggerCrawford =
    !nextPostCrawford &&
    !wasCrawford &&
    (match.score.white === match.target - 1 || match.score.black === match.target - 1);
  return {
    target: match.target,
    score: match.score,
    cubeValue: 1,
    cubeOwner: 'center',
    pendingOffer: null,
    isCrawfordGame: triggerCrawford,
    postCrawford: nextPostCrawford,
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
  return match.score.white >= match.score.black ? 'white' : 'black';
}

/** Next cube value (doubled), capped at 64. */
export function nextCubeValue(current: CubeValue): CubeValue {
  switch (current) {
    case 1:
      return 2;
    case 2:
      return 4;
    case 4:
      return 8;
    case 8:
      return 16;
    case 16:
      return 32;
    case 32:
    case 64:
      return 64;
  }
}

/**
 * True iff `side` may offer a double right now. Requires:
 *   - cube enabled in settings (checked by caller),
 *   - no pending offer already on the table,
 *   - not the Crawford game,
 *   - cube unowned (centered) OR owned by `side`,
 *   - cube not already at 64 (no further doubling possible).
 */
export function canOfferDouble(match: MatchState, side: Side): boolean {
  if (match.pendingOffer !== null) return false;
  if (match.isCrawfordGame) return false;
  if (match.cubeValue === 64) return false;
  return match.cubeOwner === 'center' || match.cubeOwner === side;
}

/** Apply an offer from `side`. Caller must have verified `canOfferDouble`. */
export function offerDouble(match: MatchState, side: Side): MatchState {
  return {
    ...match,
    pendingOffer: {
      offeredBy: side,
      proposedValue: nextCubeValue(match.cubeValue),
    },
  };
}

/**
 * Accept the pending offer. The cube doubles and ownership transfers
 * to the recipient. Caller must have verified `pendingOffer !== null`.
 */
export function acceptDouble(match: MatchState): MatchState {
  const offer = match.pendingOffer;
  if (offer === null) return match;
  const recipient: Side = offer.offeredBy === 'white' ? 'black' : 'white';
  return {
    ...match,
    cubeValue: offer.proposedValue,
    cubeOwner: recipient,
    pendingOffer: null,
  };
}

/**
 * Drop the pending offer. The offerer wins the current stake
 * (`match.cubeValue` — the pre-offer value). Returns the
 * `GameResult` and the match with the offer cleared but **not** with
 * the result folded in yet — the reducer folds it via
 * {@link applyGameResult} the same way it folds other game endings.
 */
export function dropDouble(match: MatchState): {
  readonly match: MatchState;
  readonly result: GameResult;
} {
  const offer = match.pendingOffer;
  if (offer === null) {
    // Defensive — caller should have guarded. Produce a no-op result.
    return {
      match,
      result: { winner: 'white', loser: 'black', type: 'normal', points: 1 },
    };
  }
  const winner = offer.offeredBy;
  const loser: Side = winner === 'white' ? 'black' : 'white';
  return {
    match: { ...match, pendingOffer: null },
    result: { winner, loser, type: 'normal', points: 1 },
  };
}
