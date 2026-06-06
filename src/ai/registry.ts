/**
 * AI strategy registry.
 *
 * A small in-memory map from string id → `AIStrategy` instance. Lets
 * the tournament harness — and any other consumer — look up engines
 * by id, including engines that are not part of the player-facing
 * built-in tier set.
 *
 * **Two flavours of engine:**
 *
 *   1. **Built-in tiers** (`beginner`, `intermediate`, `expert`,
 *      `expert-plus`). These are part of the persisted game state
 *      (`aiDifficulty` in the reducer) and appear in the settings UI.
 *      Their ids are members of `AIStrategyId`, which is a literal
 *      union. Adding a new built-in tier requires touching the union,
 *      the settings UI, the stats bucket, and the persistence shape
 *      validator (which bumps the schema version). See
 *      `docs/extending-ai-engines.md` §"Add a built-in tier".
 *
 *   2. **Tournament-only engines.** Any strategy registered here whose
 *      id is NOT in `AIStrategyId`. These are invisible to the UI and
 *      to persistence — they only exist for engine-vs-engine matches
 *      via `scripts/tournament.ts`. Adding one is zero changes to the
 *      app and zero schema bumps. See
 *      `docs/extending-ai-engines.md` §"Add a tournament-only engine".
 *
 * Built-ins are registered explicitly by `src/ai/index.ts` on import
 * (the strategy files themselves stay side-effect free). The CLI
 * (`scripts/tournament.ts`) dynamically imports user-supplied files
 * via its `--load` flag and expects them to either default-export an
 * `AIStrategy` or call `registerStrategy` at module load.
 *
 * Pure module — no DOM, no React, no `localStorage`.
 */

import type { AIStrategy } from './strategy';

const registry = new Map<string, AIStrategy>();

/**
 * Register a strategy. Throws if an entry with the same id is already
 * registered. Use {@link unregisterStrategy} first if you want to
 * overwrite (tests do this; production code should not).
 */
export function registerStrategy(strategy: AIStrategy): void {
  if (registry.has(strategy.id)) {
    throw new Error(
      `registerStrategy: id '${strategy.id}' is already registered. ` +
        `Call unregisterStrategy first if intentional.`
    );
  }
  registry.set(strategy.id, strategy);
}

/** Remove a registration. Returns true iff something was removed. */
export function unregisterStrategy(id: string): boolean {
  return registry.delete(id);
}

/** Look up a strategy. Returns `undefined` if not registered. */
export function getStrategy(id: string): AIStrategy | undefined {
  return registry.get(id);
}

/** Look up a strategy. Throws if not registered. */
export function getStrategyOrThrow(id: string): AIStrategy {
  const s = registry.get(id);
  if (s === undefined) {
    throw new Error(
      `getStrategyOrThrow: no strategy registered for id '${id}'. ` +
        `Registered: ${[...registry.keys()].join(', ') || '(none)'}.`
    );
  }
  return s;
}

/** All registered strategy instances, in registration order. */
export function allRegisteredStrategies(): ReadonlyArray<AIStrategy> {
  return [...registry.values()];
}

/** All registered ids, in registration order. */
export function allRegisteredIds(): ReadonlyArray<string> {
  return [...registry.keys()];
}

/**
 * Reset the registry to empty. **Tests only.** Production code never
 * needs this — built-ins re-register on the next import only via
 * `src/ai/index.ts`, which has already run by the time anything else
 * has imported `src/ai`.
 */
export function _resetRegistryForTests(): void {
  registry.clear();
}
