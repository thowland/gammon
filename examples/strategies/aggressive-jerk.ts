/**
 * Tournament-only engine: "Aggressive Jerk".
 *
 * Identical to `expert-plus` (the 2-ply expectimax tier) with one
 * override: whenever there is at least one legal turn-play that hits
 * an opposing checker, the Jerk restricts its choice to the set of
 * hitting plays — even when a safer non-hitting play would be
 * strictly better positionally. Among the hitting plays it falls back
 * to `expert-plus`'s evaluator to pick the strongest hit, so it's
 * still tactically competent within the "must hit" constraint.
 *
 * Hypothesis: aggression should be slightly worse than `expert-plus`
 * on average. Hits are usually good, but a 2-ply evaluator already
 * picks them when they're correct; the trade is that the Jerk takes
 * hits in positions where the cost (a return shot at a critical blot,
 * a broken inner board) outweighs the tempo gain.
 *
 * Cube methods: delegated wholesale to `expert-plus`. We're testing
 * move-selection differences only.
 *
 * Run as:
 *   npm run tournament -- --load examples/strategies/aggressive-jerk.ts \
 *     --engines aggressive-jerk,expert-plus --matches 100 --target 5
 */

import type { Board, Side } from '../../src/rules/board';
import type { TurnPlay } from '../../src/rules/turnPlay';
import { applySingleMove } from '../../src/rules/turnPlay';
import type { AIStrategy, AIStrategyContext, AICubeContext } from '../../src/ai/strategy';
import { expertPlusStrategy } from '../../src/ai';

/**
 * Count opposing checkers hit by replaying a turn-play move-by-move
 * against `startBoard`. Each `applySingleMove` returns `hit: true`
 * when its destination held a lone opposing blot at the time of the
 * move, so we sum those flags.
 */
function countHits(play: TurnPlay, startBoard: Board, side: Side): number {
  let board = startBoard;
  let hits = 0;
  for (const move of play.moves) {
    const result = applySingleMove(board, move, side);
    board = result.board;
    if (result.hit) hits++;
  }
  return hits;
}

class AggressiveJerkStrategy implements AIStrategy {
  readonly id = 'aggressive-jerk';
  readonly displayName = 'Aggressive Jerk';

  chooseTurnPlay(legalPlays: ReadonlyArray<TurnPlay>, ctx: AIStrategyContext): TurnPlay {
    if (legalPlays.length === 0) {
      throw new Error('AggressiveJerkStrategy.chooseTurnPlay: legalPlays is empty');
    }
    if (legalPlays.length === 1) return legalPlays[0]!;

    // Partition into hitting and non-hitting plays.
    const hitting: TurnPlay[] = [];
    for (const play of legalPlays) {
      if (countHits(play, ctx.board, ctx.side) > 0) {
        hitting.push(play);
      }
    }

    // No hits available — defer entirely to expert-plus.
    if (hitting.length === 0) {
      return expertPlusStrategy.chooseTurnPlay(legalPlays, ctx);
    }

    // At least one hit. Force the choice to the hitting subset and let
    // expert-plus pick the strongest hit (typically the multi-hit play
    // or the one that leaves the safest residual blot pattern).
    return expertPlusStrategy.chooseTurnPlay(hitting, ctx);
  }

  shouldOfferDouble(ctx: AICubeContext): boolean {
    return expertPlusStrategy.shouldOfferDouble(ctx);
  }

  shouldAcceptDouble(ctx: AICubeContext): boolean {
    return expertPlusStrategy.shouldAcceptDouble(ctx);
  }
}

const aggressiveJerkStrategy: AIStrategy = new AggressiveJerkStrategy();
export default aggressiveJerkStrategy;
