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
import type { AIStrategy, AIStrategyContext } from './strategy';
import { DEFAULT_WEIGHTS, evaluatePosition } from './heuristics';

/** Cumulative probabilities (in % out of 100) for choosing #1 / #2 / #3. */
const PICK_TOP_1_THRESHOLD = 70; // 0..69
const PICK_TOP_2_THRESHOLD = 90; // 70..89

class IntermediateStrategy implements AIStrategy {
  readonly id = 'intermediate' as const;
  readonly displayName = 'Intermediate';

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
