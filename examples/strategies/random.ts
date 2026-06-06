/**
 * Example tournament-only engine: uniform-random play.
 *
 * Picks a uniformly random member of `legalPlays` using the injected
 * `Rng`. Useful as:
 *
 *   - A copy-paste starting point for new engines.
 *   - A baseline "floor" opponent for tournament runs — strength below
 *     Beginner, since Beginner at least prefers higher pip-reduction
 *     moves.
 *
 * Usage (from the project root):
 *
 *     npm run tournament -- \
 *       --load examples/strategies/random.ts \
 *       --engines random,beginner,intermediate,expert,expert-plus \
 *       --matches 50
 *
 * The CLI's `--load` flag dynamic-imports this file. Because we use a
 * **default export**, the CLI registers the strategy automatically; we
 * could equivalently call `registerStrategy` ourselves at module load.
 *
 * Cube competence: this baseline never offers a double and always
 * takes one. That's deliberately weak — it isolates "raw move
 * selection skill" from cube skill.
 *
 * See `docs/extending-ai-engines.md` for the full integration guide.
 */

import type { TurnPlay } from '../../src/rules/turnPlay';
import type { AIStrategy, AIStrategyContext, AICubeContext } from '../../src/ai/strategy';

class RandomStrategy implements AIStrategy {
  readonly id = 'random';
  readonly displayName = 'Random';

  chooseTurnPlay(legalPlays: ReadonlyArray<TurnPlay>, context: AIStrategyContext): TurnPlay {
    if (legalPlays.length === 0) {
      throw new Error('RandomStrategy.chooseTurnPlay: legalPlays is empty');
    }
    const idx = context.rng.nextInt(legalPlays.length);
    return legalPlays[idx]!;
  }

  shouldOfferDouble(_context: AICubeContext): boolean {
    return false;
  }

  shouldAcceptDouble(_context: AICubeContext): boolean {
    return true;
  }
}

const randomStrategy: AIStrategy = new RandomStrategy();
export default randomStrategy;
