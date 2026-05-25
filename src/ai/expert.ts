/**
 * Expert AI strategy.
 *
 * Per ADR-0019 (tightens PRD §3.2):
 *   > Always picks the best move under {@link EXPERT_WEIGHTS}. The
 *   > original spec called for a 5% slip to the #2 play; playtesting
 *   > showed Expert was too beatable, so the slip was removed and the
 *   > positional weights were extended (see {@link EXPERT_WEIGHTS}).
 *
 * Implementation:
 *   1. Rank every legal turn-play with {@link evaluatePosition} using
 *      {@link EXPERT_WEIGHTS} (key-point bonus, back-checker penalty,
 *      tighter blot weighting, stronger home-board emphasis).
 *   2. Pick the top-ranked play. Ties are broken by the original index
 *      so behaviour is deterministic given identical inputs.
 *
 * Determinism: no calls to {@link AIStrategyContext.rng}; the strategy
 * is fully deterministic given `(legalPlays, board, side, dice)`.
 */

import type { TurnPlay } from '../rules/turnPlay';
import type { AICubeContext, AIStrategy, AIStrategyContext } from './strategy';
import { canOfferDouble } from '../rules/match';
import { EXPERT_WEIGHTS, cubeWinChance, evaluatePosition } from './heuristics';

/**
 * Expert doubling window — tighter than intermediate. The expert offers
 * earlier (lower threshold) because it's confident in its proxy, and
 * recognises "too good to double" earlier (upper threshold).
 *
 * Take-point sits slightly under the textbook 25% to account for the
 * value of holding the cube after taking (the re-double right that
 * comes with cube ownership is worth ~3% in equity).
 */
const EXPERT_OFFER_LOW = 0.55;
const EXPERT_OFFER_HIGH = 0.78;
const EXPERT_TAKE_POINT = 0.22;

class ExpertStrategy implements AIStrategy {
  readonly id = 'expert' as const;
  readonly displayName = 'Expert';

  /**
   * Cube decisions (ADR-0021). See module-level constants for the
   * doubling window and take-point rationale.
   */
  shouldOfferDouble(context: AICubeContext): boolean {
    if (!canOfferDouble(context.match, context.side)) return false;
    const p = cubeWinChance(context.board, context.side);
    return p >= EXPERT_OFFER_LOW && p <= EXPERT_OFFER_HIGH;
  }

  shouldAcceptDouble(context: AICubeContext): boolean {
    return cubeWinChance(context.board, context.side) >= EXPERT_TAKE_POINT;
  }

  chooseTurnPlay(legalPlays: ReadonlyArray<TurnPlay>, context: AIStrategyContext): TurnPlay {
    if (legalPlays.length === 0) {
      throw new Error('ExpertStrategy.chooseTurnPlay: legalPlays is empty');
    }
    if (legalPlays.length === 1) return legalPlays[0]!;

    const ranked = rankPlays(legalPlays, context);
    return ranked[0]!.play;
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
