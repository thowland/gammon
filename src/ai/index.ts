/**
 * Public AI module exports.
 *
 * Consumers (the UI layer in `src/ui/GameProvider.tsx`) read the
 * difficulty level out of state and call {@link strategyById} to get
 * the corresponding {@link AIStrategy} singleton. Strategies are
 * stateless so a single instance per id is reused.
 *
 * **Registry.** The four built-in tiers (`beginner`, `intermediate`,
 * `expert`, `expert-plus`) are registered on first import of this
 * module via {@link registerStrategy}. Tournament-only engines can
 * register themselves later (typically loaded by
 * `scripts/tournament.ts`'s `--load` flag) — they live in the same
 * registry but their ids are NOT members of {@link AIStrategyId} and
 * they are never persisted. See `docs/extending-ai-engines.md`.
 */

import type { AIStrategy, AIStrategyId } from './strategy';
import { beginnerStrategy } from './beginner';
import { intermediateStrategy } from './intermediate';
import { expertStrategy } from './expert';
import { expertPlusStrategy } from './expertPlus';
import { getStrategyOrThrow, registerStrategy } from './registry';

export type { AICubeContext, AIStrategy, AIStrategyId, AIStrategyContext } from './strategy';
export { deterministicShuffle } from './strategy';
export {
  type EvaluationWeights,
  DEFAULT_WEIGHTS,
  EXPERT_WEIGHTS,
  BEGINNER_WEIGHTS,
  pipCount,
  blots,
  blotExposure,
  pointsHeld,
  homeBoardPoints,
  primeLength,
  barPenalty,
  racePosition,
  evaluatePosition,
  cubeWinChance,
  // Sprint 12 additions:
  containment,
  builders,
  effectivePipCount,
  closeoutProximity,
} from './heuristics';
export { beginnerStrategy } from './beginner';
export { intermediateStrategy } from './intermediate';
export { expertStrategy } from './expert';
export { expertPlusStrategy, expandDiceCombos } from './expertPlus';
// Tuneable surface, namespaced so consumers see it's not invariant.
export * as expertPlusConfig from './expertPlusConfig';
export {
  type GameOutcome,
  type MatchOutcome,
  type PlayMatchOptions,
  DEFAULT_MAX_GAMES_PER_MATCH,
  DEFAULT_MAX_HALF_TURNS_PER_GAME,
  playGame,
  playMatch,
} from './tournament';
export {
  allRegisteredIds,
  allRegisteredStrategies,
  getStrategy,
  getStrategyOrThrow,
  registerStrategy,
  unregisterStrategy,
} from './registry';

// Register built-in tiers on first import. Strategy files themselves
// remain side-effect free; centralising registration here keeps the
// load order obvious. Built-ins are registered exactly once at first
// load; subsequent imports of this module are cache hits.
registerStrategy(beginnerStrategy);
registerStrategy(intermediateStrategy);
registerStrategy(expertStrategy);
registerStrategy(expertPlusStrategy);

/**
 * Map a built-in difficulty id to its strategy singleton.
 *
 * Total over {@link AIStrategyId}; throws only if the registry has
 * been tampered with by tests. For arbitrary string ids (including
 * tournament-only engine ids) use {@link getStrategyOrThrow}.
 */
export function strategyById(id: AIStrategyId): AIStrategy {
  return getStrategyOrThrow(id);
}

/**
 * All built-in ids in display order — used by the settings UI and the
 * persistence shape validator. Does NOT include tournament-only
 * engines registered via {@link registerStrategy}; use
 * {@link allRegisteredIds} for the full set including those.
 */
export const ALL_STRATEGY_IDS: ReadonlyArray<AIStrategyId> = [
  'beginner',
  'intermediate',
  'expert',
  'expert-plus',
];
