/**
 * Tournament-only engine: "Neville" — peace at any price.
 *
 * A pacifist counterpart to the Aggressive Jerk. Two overrides on top
 * of expert-plus:
 *
 *   1. **Never hit.** Filter out any play that would send an opposing
 *      checker to the bar. If every legal play hits (rare but
 *      possible — e.g., a forced bar-entry onto an opponent's blot),
 *      Neville reluctantly takes the move-set with the *fewest* hits.
 *      It would rather not be hitting, but the rules require him to
 *      use his dice.
 *
 *   2. **Cover, cover, cover.** Among the pacifist subset, pick the
 *      play that leaves the fewest own blots. Among ties, defer to
 *      expert-plus's evaluator for everything else.
 *
 * Hypothesis: Neville will lose badly to both expert-plus and
 * aggressive-jerk. He gives up tempo by refusing hits AND positional
 * complexity by single-mindedly chasing zero-blot positions.
 *
 * Cube methods: delegated wholesale to expert-plus.
 *
 * Run as:
 *   npm run tournament -- --load examples/strategies/neville.ts \
 *     --engines neville,expert-plus --matches 100 --target 5
 */

import type { Board, Side } from '../../src/rules/board';
import type { TurnPlay } from '../../src/rules/turnPlay';
import { applySingleMove } from '../../src/rules/turnPlay';
import type { AIStrategy, AIStrategyContext, AICubeContext } from '../../src/ai/strategy';
import { blots, expertPlusStrategy } from '../../src/ai';

/** Count opposing checkers hit by replaying the play move-by-move. */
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

class NevilleStrategy implements AIStrategy {
  readonly id = 'neville';
  readonly displayName = 'Neville';

  chooseTurnPlay(legalPlays: ReadonlyArray<TurnPlay>, ctx: AIStrategyContext): TurnPlay {
    if (legalPlays.length === 0) {
      throw new Error('NevilleStrategy.chooseTurnPlay: legalPlays is empty');
    }
    if (legalPlays.length === 1) return legalPlays[0]!;

    // Stage 1: pacifism filter. Prefer plays that hit nothing; if
    // none exist (every move-set forces a hit), keep the minimum-hits
    // subset so Neville is still required to play.
    const withHits = legalPlays.map((play) => ({
      play,
      hits: countHits(play, ctx.board, ctx.side),
    }));
    const minHits = withHits.reduce((m, x) => Math.min(m, x.hits), Infinity);
    const pacifistSubset = withHits.filter((x) => x.hits === minHits).map((x) => x.play);

    if (pacifistSubset.length === 1) return pacifistSubset[0]!;

    // Stage 2: cover filter. Among the pacifist subset, keep the
    // plays that leave the fewest own blots in the resulting board.
    const withBlots = pacifistSubset.map((play) => ({
      play,
      blots: blots(play.resultingBoard, ctx.side),
    }));
    const minBlots = withBlots.reduce((m, x) => Math.min(m, x.blots), Infinity);
    const coveredSubset = withBlots.filter((x) => x.blots === minBlots).map((x) => x.play);

    if (coveredSubset.length === 1) return coveredSubset[0]!;

    // Stage 3: tie-break via expert-plus on the restricted set.
    return expertPlusStrategy.chooseTurnPlay(coveredSubset, ctx);
  }

  shouldOfferDouble(ctx: AICubeContext): boolean {
    return expertPlusStrategy.shouldOfferDouble(ctx);
  }

  shouldAcceptDouble(ctx: AICubeContext): boolean {
    return expertPlusStrategy.shouldAcceptDouble(ctx);
  }
}

const nevilleStrategy: AIStrategy = new NevilleStrategy();
export default nevilleStrategy;
