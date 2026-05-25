/**
 * Beginner AI strategy.
 *
 * Per PRD §3.2:
 *   > Picks from the top 50% of candidate moves with heavy
 *   > randomisation. Ignores blot-exposure (often leaves checkers
 *   > hanging).
 *
 * Implementation:
 *   1. Score every legal turn-play with {@link evaluatePosition} using
 *      {@link BEGINNER_WEIGHTS} (which zeroes the blot and blot-
 *      exposure terms).
 *   2. Sort plays by score, descending. Take the top 50% (`ceil(n/2)`),
 *      always at least one entry.
 *   3. Sample one entry from that top half **with bias toward the
 *      front of the list**: roll a uniformly random index in
 *      `[0, topHalf.length)` once, then a second time and keep the
 *      smaller index (a simple "best of two" sample). The result is
 *      that better plays are more likely than worse ones, but the
 *      tail of the top half still gets picked occasionally — i.e.
 *      "heavy randomisation" without ever picking from the bottom
 *      half.
 *
 * Determinism: all randomness comes from {@link AIStrategyContext.rng}.
 * Tests pass `seededRng(N)` for reproducibility.
 */

import type { TurnPlay } from '../rules/turnPlay';
import type { AICubeContext, AIStrategy, AIStrategyContext } from './strategy';
import { BEGINNER_WEIGHTS, cubeWinChance, evaluatePosition } from './heuristics';

class BeginnerStrategy implements AIStrategy {
  readonly id = 'beginner' as const;
  readonly displayName = 'Beginner';

  /**
   * Cube decisions (ADR-0021).
   *
   * Per PRD §3.10 the beginner "barely uses the cube." Concretely:
   *   - {@link shouldOfferDouble} → never. The beginner ignores its
   *     own cube ownership.
   *   - {@link shouldAcceptDouble} → take when the position is at all
   *     viable (`cubeWinChance >= 0.18`), otherwise drop. Slightly
   *     more permissive than the correct ~25% threshold so the
   *     beginner takes too liberally — a realistic mistake.
   */
  shouldOfferDouble(_context: AICubeContext): boolean {
    return false;
  }

  shouldAcceptDouble(context: AICubeContext): boolean {
    return cubeWinChance(context.board, context.side) >= 0.18;
  }

  chooseTurnPlay(legalPlays: ReadonlyArray<TurnPlay>, context: AIStrategyContext): TurnPlay {
    if (legalPlays.length === 0) {
      // The reducer/UI never calls into this with an empty list, but
      // guard defensively so a bug elsewhere doesn't crash.
      throw new Error('BeginnerStrategy.chooseTurnPlay: legalPlays is empty');
    }
    if (legalPlays.length === 1) return legalPlays[0]!;

    const ranked = rankPlays(legalPlays, context);
    const topHalfCount = Math.max(1, Math.ceil(ranked.length / 2));
    const topHalf = ranked.slice(0, topHalfCount);

    // "Best of two" sample biased toward the front of `topHalf`:
    // pick two random indices in [0, topHalf.length) and keep the
    // smaller. With uniform indices the chosen index k has
    // probability (2*(N-k) - 1) / N^2, which is monotonically
    // decreasing in k.
    const i1 = context.rng.nextInt(topHalf.length);
    const i2 = context.rng.nextInt(topHalf.length);
    const chosenIdx = i1 < i2 ? i1 : i2;
    return topHalf[chosenIdx]!.play;
  }
}

/**
 * Score every legal play and return them sorted desc by score.
 * Stable on equal scores via a secondary key (the play's index in the
 * input). The strategy passes `BEGINNER_WEIGHTS` so blot exposure is
 * ignored — the very behaviour the PRD asks for.
 */
function rankPlays(
  legalPlays: ReadonlyArray<TurnPlay>,
  context: AIStrategyContext
): Array<{ play: TurnPlay; score: number; originalIndex: number }> {
  const scored = legalPlays.map((play, originalIndex) => ({
    play,
    score: evaluatePosition(play.resultingBoard, context.side, BEGINNER_WEIGHTS),
    originalIndex,
  }));
  // Sort desc by score; stable on ties via originalIndex ascending.
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.originalIndex - b.originalIndex;
  });
  return scored;
}

/** Singleton instance. Stateless — safe to share. */
export const beginnerStrategy: AIStrategy = new BeginnerStrategy();
