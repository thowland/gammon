/**
 * Unit tests for the AI strategy registry.
 *
 * The registry is the seam that lets the tournament CLI and any other
 * consumer look up engines by id, including tournament-only engines
 * loaded at runtime via `--load`. The tests confirm:
 *
 *   - Built-ins are registered on first import of `src/ai` (a
 *     side-effect of importing `src/ai/index.ts`).
 *   - Register/lookup/unregister round-trip for arbitrary strategies.
 *   - Duplicate registration throws.
 *   - `getStrategyOrThrow` produces a useful error message listing
 *     registered ids.
 */

import { describe, it, expect } from 'vitest';
import type { TurnPlay } from '../../src/rules/turnPlay';
import type { AIStrategy, AIStrategyContext, AICubeContext } from '../../src/ai/strategy';
import {
  ALL_STRATEGY_IDS,
  allRegisteredIds,
  allRegisteredStrategies,
  getStrategy,
  getStrategyOrThrow,
  registerStrategy,
  strategyById,
  unregisterStrategy,
} from '../../src/ai';

/** A trivial test strategy. Picks the first play, never doubles, always takes. */
function makeFakeStrategy(id: string, displayName = id): AIStrategy {
  return {
    id,
    displayName,
    chooseTurnPlay(legalPlays: ReadonlyArray<TurnPlay>, _ctx: AIStrategyContext): TurnPlay {
      return legalPlays[0]!;
    },
    shouldOfferDouble(_ctx: AICubeContext): boolean {
      return false;
    },
    shouldAcceptDouble(_ctx: AICubeContext): boolean {
      return true;
    },
  };
}

describe('AI registry — built-ins', () => {
  it('registers all four built-in tiers on first import', () => {
    const ids = allRegisteredIds();
    for (const builtIn of ALL_STRATEGY_IDS) {
      expect(ids).toContain(builtIn);
    }
  });

  it('strategyById returns the same instance as getStrategyOrThrow for built-ins', () => {
    for (const id of ALL_STRATEGY_IDS) {
      expect(strategyById(id)).toBe(getStrategyOrThrow(id));
    }
  });

  it('allRegisteredStrategies includes all built-in instances', () => {
    const instances = allRegisteredStrategies();
    const ids = instances.map((s) => s.id);
    for (const builtIn of ALL_STRATEGY_IDS) {
      expect(ids).toContain(builtIn);
    }
  });
});

describe('AI registry — register / unregister round-trip', () => {
  it('register makes a strategy retrievable; unregister removes it', () => {
    const fake = makeFakeStrategy('test-fake-1');
    expect(getStrategy('test-fake-1')).toBeUndefined();

    registerStrategy(fake);
    expect(getStrategy('test-fake-1')).toBe(fake);
    expect(getStrategyOrThrow('test-fake-1')).toBe(fake);
    expect(allRegisteredIds()).toContain('test-fake-1');

    expect(unregisterStrategy('test-fake-1')).toBe(true);
    expect(getStrategy('test-fake-1')).toBeUndefined();
    expect(allRegisteredIds()).not.toContain('test-fake-1');
  });

  it('unregister returns false for an unknown id', () => {
    expect(unregisterStrategy('definitely-not-registered')).toBe(false);
  });

  it('register throws on duplicate id', () => {
    const fake = makeFakeStrategy('test-fake-dup');
    registerStrategy(fake);
    expect(() => registerStrategy(makeFakeStrategy('test-fake-dup'))).toThrow(/already registered/);
    unregisterStrategy('test-fake-dup');
  });

  it('re-registration succeeds after unregistering', () => {
    const a = makeFakeStrategy('test-fake-rereg');
    const b = makeFakeStrategy('test-fake-rereg', 'replacement');
    registerStrategy(a);
    expect(unregisterStrategy('test-fake-rereg')).toBe(true);
    registerStrategy(b);
    expect(getStrategy('test-fake-rereg')).toBe(b);
    unregisterStrategy('test-fake-rereg');
  });
});

describe('AI registry — error messages', () => {
  it('getStrategyOrThrow lists registered ids in the error', () => {
    let captured = '';
    try {
      getStrategyOrThrow('no-such-strategy');
    } catch (err) {
      captured = err instanceof Error ? err.message : String(err);
    }
    expect(captured).toContain("'no-such-strategy'");
    // At minimum the built-ins should appear in the listing.
    for (const builtIn of ALL_STRATEGY_IDS) {
      expect(captured).toContain(builtIn);
    }
  });
});
