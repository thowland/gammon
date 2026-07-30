# Adding a new AI engine

Gammon's AI is a Strategy pattern (CLAUDE.md invariant 3). Every engine implements a small interface, and a tiny registry knows how to look them up by id. This document covers both ways to add an engine:

1. **Tournament-only engine** — fastest path. Zero changes to the app or the persistence schema. Used to prototype new ideas and pit them against the existing tiers via `npm run tournament -- --load <path>`.
2. **Built-in difficulty tier** — appears in the settings UI, persists across sessions, shows up in stats. A few more touchpoints because it joins the persisted state.

Read both — they share the same `AIStrategy` contract.

## The `AIStrategy` contract

An engine is anything that implements [`AIStrategy`](../src/ai/strategy.ts):

```ts
interface AIStrategy {
  readonly id: string;
  readonly displayName: string;

  chooseTurnPlay(legalPlays: ReadonlyArray<TurnPlay>, context: AIStrategyContext): TurnPlay;

  shouldOfferDouble(context: AICubeContext): boolean;
  shouldAcceptDouble(context: AICubeContext): boolean;
}
```

The contract:

- **`chooseTurnPlay` MUST return a member of `legalPlays`.** The rules engine has already enumerated every legal turn-play. Pick one — do not fabricate moves. This is the structural fence behind CLAUDE.md invariant 2 (the AI cannot cheat).
- **It MUST be deterministic given the same inputs and a same-seeded `context.rng`.** Tests rely on this.
- **It MUST NOT mutate any input.** No in-place sort of `legalPlays`; `context.board` is frozen-by-convention.
- **It MAY read only what's in the context.** That's `board`, `side`, `dice`, and `rng`. No global RNG access (`Math.random`, `crypto`). No DOM, no React, no `localStorage`. The architecture's `no-restricted-imports` lint rule blocks these for files inside `src/ai/**`.
- **`shouldOfferDouble` / `shouldAcceptDouble`** decide cube actions. Return booleans from whatever cube model you want (heuristic win-chance proxy, rollout, fixed thresholds, never-offer/always-take baseline). The rules engine still validates legality — returning `true` from `shouldOfferDouble` in Crawford or with cube at 64 is rejected by `canOfferDouble`. Beginner-level engines can safely no-op (return `false` / `true` respectively); ignoring the cube costs equity but never breaks anything.

`AIStrategyContext` and `AICubeContext` are defined alongside the interface in [`src/ai/strategy.ts`](../src/ai/strategy.ts).

## Path 1 — Tournament-only engine

The fastest way to test a new engine idea. No edits anywhere in `src/`, no schema bumps, no UI changes. Use this whenever you want to:

- Prototype a new evaluation function and see whether it beats Expert.
- Benchmark against a baseline like uniform-random.
- Tune constants by running many tournaments with slightly different settings.

### Step 1 — write the strategy file

Put it anywhere outside `src/`. Convention is `examples/strategies/<name>.ts`. The canonical minimal example is [`examples/strategies/random.ts`](../examples/strategies/random.ts) — start by copying it.

```ts
// examples/strategies/my-engine.ts
import type { TurnPlay } from '../../src/rules/turnPlay';
import type { AIStrategy, AIStrategyContext, AICubeContext } from '../../src/ai/strategy';
import { evaluatePosition, EXPERT_WEIGHTS } from '../../src/ai/heuristics';

class MyEngine implements AIStrategy {
  readonly id = 'my-engine';
  readonly displayName = 'My Engine';

  chooseTurnPlay(legalPlays: ReadonlyArray<TurnPlay>, ctx: AIStrategyContext): TurnPlay {
    if (legalPlays.length === 1) return legalPlays[0]!;
    // Your move selection here. This example just reuses EXPERT_WEIGHTS;
    // replace with whatever you're prototyping.
    return [...legalPlays]
      .map((play) => ({
        play,
        score: evaluatePosition(play.resultingBoard, ctx.side, EXPERT_WEIGHTS),
      }))
      .sort((a, b) => b.score - a.score)[0]!.play;
  }

  shouldOfferDouble(_ctx: AICubeContext): boolean {
    return false;
  }
  shouldAcceptDouble(_ctx: AICubeContext): boolean {
    return true;
  }
}

export default new MyEngine();
```

Three valid export shapes — the CLI accepts any:

1. `export default <strategy>` — recommended.
2. `export const strategy: AIStrategy = …`.
3. Side-effecting: call `registerStrategy(...)` at module load.

### Step 2 — run a tournament

```bash
npm run tournament -- \
  --load examples/strategies/my-engine.ts \
  --engines my-engine,beginner,intermediate,expert,expert-plus \
  --matches 100 \
  --target 5 \
  --out docs/tournament-my-engine.md
```

`--load` can be repeated to register multiple engines:

```bash
npm run tournament -- \
  --load examples/strategies/my-engine.ts \
  --load examples/strategies/random.ts \
  --engines random,my-engine,expert-plus \
  --matches 50
```

### Step 3 — interpret the report

The Markdown report at `--out` has:

- **Elo ratings** fit by Bradley-Terry MLE from pairwise match counts. Mean anchored at 1500 so the scale is stable across runs.
- **Win matrix** with 95% Wilson score intervals.
- **Per-pairing detail** with avg games/match and avg half-turns/match — useful for spotting engines that win by stalling.

The `expert-plus` vs `expert` baseline is roughly +250 Elo. Use that as your unit: an engine that's clearly stronger than expert-plus should rate ~250 above it across 100+ matches.

## Path 2 — built-in difficulty tier

Add this when the engine is good enough that a human player will actually want it as a setting. It then appears in the settings dropdown, persists in `localStorage`, and gets its own stats bucket.

There are five touchpoints because the id becomes part of the persisted schema.

### Step 1 — widen the `AIStrategyId` union

Open [`src/ai/strategy.ts`](../src/ai/strategy.ts):

```ts
export type AIStrategyId = 'beginner' | 'intermediate' | 'expert' | 'expert-plus' | 'my-tier';
```

That single edit will surface TypeScript errors at the other places this union is exhaustively switched on (`strategyById`, the settings panel display order, the persistence shape validator, the stats bucket). Each error is a step on this list.

### Step 2 — write the strategy file under `src/ai/`

Convention is `src/ai/myTier.ts`. Use [`src/ai/expert.ts`](../src/ai/expert.ts) or [`src/ai/expertPlus.ts`](../src/ai/expertPlus.ts) as a template. Same contract as Path 1; lives inside `src/ai/` so the lint fences apply automatically.

### Step 3 — register the built-in

In [`src/ai/index.ts`](../src/ai/index.ts), import the new strategy and call `registerStrategy` at the bottom of the file alongside the existing built-ins. Then add the id to `ALL_STRATEGY_IDS`:

```ts
import { myTierStrategy } from './myTier';
export { myTierStrategy } from './myTier';
// ...
registerStrategy(myTierStrategy);

export const ALL_STRATEGY_IDS: ReadonlyArray<AIStrategyId> = [
  'beginner',
  'intermediate',
  'expert',
  'expert-plus',
  'my-tier',
];
```

`strategyById(id: AIStrategyId)` already delegates to the registry, so no switch to update.

### Step 4 — update the persistence shape and reducer guards

Two places to add the new literal:

- [`src/state/persistence.ts`](../src/state/persistence.ts) — the `isPlainGameStateShape` check that validates an `aiDifficulty` value before accepting a load. Add `'my-tier'` to the allowed set.
- [`src/state/game.ts`](../src/state/game.ts) — the `SetAIDifficulty` action's validator (look for the chain of `action.difficulty !== ...` checks). Add the new id.

Bump `SCHEMA_VERSION` in `game.ts` by one and update its History block. Add a matching `MIGRATIONS` entry (ADR-0027) so prior-version saves forward-migrate rather than being discarded; a save is only discarded when no migration path is provided.

### Step 5 — add a stats bucket

[`src/state/stats.ts`](../src/state/stats.ts)'s `emptyStats()` lists buckets explicitly. Add `'my-tier': zeroBucket(),`.

### Step 6 — tests

Two tests are mandatory:

1. **Deterministic-under-seeded-RNG**: pick a curated board and dice, assert the engine picks the same play twice with the same seed.
2. **Always-legal**: sweep ~200 seeded random positions; assert the chosen play is a member of `legalPlays`.

Use [`tests/integration/strategyStrengthExpertPlus.test.ts`](../tests/integration/strategyStrengthExpertPlus.test.ts) as a model for a **strength regression** test if the new tier is meant to be stronger than the next one down — assert it wins ≥ 60% over N seeded games. That test (and similar future ones) protects you against silent regressions when constants get tuned.

### Step 7 — tournament-verify

Before opening a PR, run a full tournament with the new tier included:

```bash
npm run tournament -- --matches 100 --target 5
```

The Elo ladder should show the new tier where you'd expect it. Commit the resulting `docs/tournament-results-<date>.md` so the comparison is on record.

## Common pitfalls

- **`chooseTurnPlay` returns a reference not in `legalPlays`.** The reducer applies your chosen `TurnPlay` move-by-move against the rules engine, so a fabricated play will silently produce illegal moves or no-ops. Always return a `legalPlays[i]` reference.
- **Calling the RNG directly.** Use `ctx.rng` (the injected `Rng`) for any randomness. Calling `Math.random()` makes the engine non-deterministic and breaks tests. Calling `crypto.getRandomValues` directly violates the "AI cannot cheat" structural fence (the dice subsystem is the only place that may).
- **Mutating `legalPlays` or `context.board`.** TypeScript marks them as `readonly`, but a JavaScript runtime will let you `.sort()` in place. Don't — sort a copy.
- **Forgetting cube methods.** They're required by the interface. A safe default is `shouldOfferDouble: () => false; shouldAcceptDouble: () => true;` — costs equity vs cube-competent engines but never breaks the rules.
- **For built-in tiers, forgetting to bump the schema version.** v(n) saves with the new id will fail the v(n) validator on a v(n) build that doesn't include the new id (and vice versa). The schema bump enforces a clean cutover.

## Reference: the registry API

Exported from `src/ai`:

```ts
function registerStrategy(strategy: AIStrategy): void;
function unregisterStrategy(id: string): boolean;
function getStrategy(id: string): AIStrategy | undefined;
function getStrategyOrThrow(id: string): AIStrategy;
function allRegisteredStrategies(): ReadonlyArray<AIStrategy>;
function allRegisteredIds(): ReadonlyArray<string>;

// Typed convenience for built-ins only:
function strategyById(id: AIStrategyId): AIStrategy;
const ALL_STRATEGY_IDS: ReadonlyArray<AIStrategyId>;
```

The four built-ins register themselves on first import of `src/ai/index.ts`. Tournament-only engines register themselves when their file is dynamic-imported (typically by the CLI's `--load` flag).

See [`src/ai/registry.ts`](../src/ai/registry.ts) for the implementation — it's ~70 lines.
