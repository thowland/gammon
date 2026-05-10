/**
 * Expert AI strategy.
 *
 * Per PRD §3.2:
 *   > Picks the best move ~95% of the time; small slip otherwise.
 *   > Full positional heuristic, careful blot-exposure weighting.
 *
 * Implementation:
 *   1. Rank every legal turn-play with {@link evaluatePosition} using
 *      {@link EXPERT_WEIGHTS} (a tighter blot-exposure / home-board
 *      weighting than the default).
 *   2. With probability 0.95, pick the #1 play.
 *   3. With probability 0.05, "slip" to the #2 play (uniform between
 *      #1 and #2 — we just pick #2, falling back to #1 when only one
 *      play exists).
 *
 * Determinism: all randomness comes from {@link AIStrategyContext.rng}.
 */

import type { TurnPlay } from '../rules/turnPlay';
import type { AIStrategy, AIStrategyContext } from './strategy';
import { EXPERT_WEIGHTS, evaluatePosition } from './heuristics';

/** Probability (in % out of 100) of picking #1. */
const PICK_TOP_1_THRESHOLD = 95;

class ExpertStrategy implements AIStrategy {
  readonly id = 'expert' as const;
  readonly displayName = 'Expert';

  chooseTurnPlay(legalPlays: ReadonlyArray<TurnPlay>, context: AIStrategyContext): TurnPlay {
    if (legalPlays.length === 0) {
      throw new Error('ExpertStrategy.chooseTurnPlay: legalPlays is empty');
    }
    if (legalPlays.length === 1) return legalPlays[0]!;

    const ranked = rankPlays(legalPlays, context);

    const draw = context.rng.nextInt(100);
    let idx: number;
    if (draw < PICK_TOP_1_THRESHOLD) {
      idx = 0;
    } else {
      idx = 1;
    }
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
    score: evaluatePosition(play.resultingBoard, context.side, EXPERT_WEIGHTS),
    originalIndex,
  }));
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.originalIndex - b.originalIndex;
  });
  return scored;
}

/** Singleton instance. Stateless — safe to share. */
export const expertStrategy: AIStrategy = new ExpertStrategy();
