/**
 * Intermediate AI strategy.
 *
 * Per PRD §3.2:
 *   > Picks the best move ~70% of the time; #2–#3 ~30%. Full positional
 *   > heuristic (pip count, blot exposure, point-making, race vs.
 *   > contact).
 *
 * Implementation:
 *   1. Rank every legal turn-play with {@link evaluatePosition} using
 *      {@link DEFAULT_WEIGHTS} (the full heuristic).
 *   2. With probability 0.70, pick the #1 play.
 *   3. With probability 0.20, pick the #2 play (or #1 when only one
 *      play exists).
 *   4. With probability 0.10, pick the #3 play (or fall back to #2
 *      then #1).
 *
 * Probability sum: 0.70 + 0.20 + 0.10 = 1.00.
 *
 * Determinism: all randomness comes from {@link AIStrategyContext.rng}.
 * The probability lottery is implemented as one uniform draw in [0, 100)
 * via `rng.nextInt(100)`.
 */

import type { TurnPlay } from '../rules/turnPlay';
import type { AICubeContext, AIStrategy, AIStrategyContext } from './strategy';
import { canOfferDouble } from '../rules/match';
import { DEFAULT_WEIGHTS, cubeWinChance, evaluatePosition } from './heuristics';

/** Cumulative probabilities (in % out of 100) for choosing #1 / #2 / #3. */
const PICK_TOP_1_THRESHOLD = 70; // 0..69
const PICK_TOP_2_THRESHOLD = 90; // 70..89

/** Doubling window for intermediate: offer between 60% and 75% win chance. */
const INTERMEDIATE_OFFER_LOW = 0.6;
const INTERMEDIATE_OFFER_HIGH = 0.75;
/** Take-point: accept when chance >= 25% (correct in theory; slightly cautious). */
const INTERMEDIATE_TAKE_POINT = 0.25;

class IntermediateStrategy implements AIStrategy {
  readonly id = 'intermediate' as const;
  readonly displayName = 'Intermediate';

  /**
   * Cube decisions (ADR-0021).
   *
   * The intermediate uses a simple doubling window:
   *   - Offer when win chance is comfortably ahead but not crushing
   *     (60% ≤ p ≤ 75%). Below 60%: too risky. Above 75%: "too good
   *     to double" — play on for the gammon.
   *   - Take when p ≥ 25% (the textbook rule).
   *
   * Defers to {@link canOfferDouble} for the gating that lives in
   * match state (Crawford, cube ownership, 64 cap, pending offer).
   */
  shouldOfferDouble(context: AICubeContext): boolean {
    if (!canOfferDouble(context.match, context.side)) return false;
    const p = cubeWinChance(context.board, context.side);
    return p >= INTERMEDIATE_OFFER_LOW && p <= INTERMEDIATE_OFFER_HIGH;
  }

  shouldAcceptDouble(context: AICubeContext): boolean {
    return cubeWinChance(context.board, context.side) >= INTERMEDIATE_TAKE_POINT;
  }

  chooseTurnPlay(legalPlays: ReadonlyArray<TurnPlay>, context: AIStrategyContext): TurnPlay {
    if (legalPlays.length === 0) {
      throw new Error('IntermediateStrategy.chooseTurnPlay: legalPlays is empty');
    }
    if (legalPlays.length === 1) return legalPlays[0]!;

    const ranked = rankPlays(legalPlays, context);

    const draw = context.rng.nextInt(100);
    let idx: number;
    if (draw < PICK_TOP_1_THRESHOLD) {
      idx = 0;
    } else if (draw < PICK_TOP_2_THRESHOLD) {
      idx = 1;
    } else {
      idx = 2;
    }
    // Clamp to actual list length.
    if (idx >= ranked.length) idx = ranked.length - 1;
    return ranked[idx]!.play;
  }
}

function rankPlays(
  legalPlays: ReadonlyArray<TurnPlay>,
  context: AIStrategyContext
): Array<{ play: TurnPlay; score: number; originalIndex: number }> {
  const scored = legalPlays.map((play, originalIndex) => ({
    play,
    score: evaluatePosition(play.resultingBoard, context.side, DEFAULT_WEIGHTS),
    originalIndex,
  }));
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.originalIndex - b.originalIndex;
  });
  return scored;
}

/** Singleton instance. Stateless — safe to share. */
export const intermediateStrategy: AIStrategy = new IntermediateStrategy();
