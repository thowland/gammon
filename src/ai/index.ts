/**
 * Public AI module exports.
 *
 * Consumers (the UI layer in `src/ui/GameProvider.tsx`) read the
 * difficulty level out of state and call {@link strategyById} to get
 * the corresponding {@link AIStrategy} singleton. Strategies are
 * stateless so a single instance per id is reused.
 */

import type { AIStrategy, AIStrategyId } from './strategy';
import { beginnerStrategy } from './beginner';
import { intermediateStrategy } from './intermediate';
import { expertStrategy } from './expert';
import { expertPlusStrategy } from './expertPlus';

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

/** Map difficulty id to strategy singleton. */
export function strategyById(id: AIStrategyId): AIStrategy {
  switch (id) {
    case 'beginner':
      return beginnerStrategy;
    case 'intermediate':
      return intermediateStrategy;
    case 'expert':
      return expertStrategy;
    case 'expert-plus':
      return expertPlusStrategy;
  }
}

/** All ids in display order — used by the settings UI in Sprint 8. */
export const ALL_STRATEGY_IDS: ReadonlyArray<AIStrategyId> = [
  'beginner',
  'intermediate',
  'expert',
  'expert-plus',
];
