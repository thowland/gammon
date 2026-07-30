# `src/ai/` — AI strategies

The Strategy pattern: each difficulty level is its own class implementing the `AIStrategy` interface. New strategies can be added without modifying existing ones — the four built-in tiers (`beginner`, `intermediate`, `expert`, `expert-plus`) are looked up via a small registry, and tournament-only experiments register dynamically.

## Invariants

- **Pure module.** No DOM, no React, no `localStorage`, no `window`. ESLint blocks `react`, `react-dom`, `../ui/*`, and the global `window`/`document`/`localStorage` here.
- **The AI cannot cheat.** Strategies receive only `(legalPlays, context)` where `context = { board, side, dice, rng }`. They cannot peek at future dice rolls; they cannot fabricate moves. The "cannot cheat" property is enforced structurally — see [`docs/architecture.md`](../../docs/architecture.md#the-ai-cannot-cheat-property).
- **Determinism.** All randomness comes through `context.rng` (`src/dice/rng.ts`). Tests pass `seededRng(N)` so strategy decisions are reproducible per seed.

## Public API summary

| File                  | Exports                                                                                                                                                                                                                                                                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `strategy.ts`         | `AIStrategy`, `AIStrategyId`, `AIStrategyContext`, `AICubeContext` interfaces (the `AIStrategy` interface includes `shouldOfferDouble` / `shouldAcceptDouble`). `deterministicShuffle(items, rng)`.                                                                                                                                     |
| `heuristics.ts`       | `EvaluationWeights`, `DEFAULT_WEIGHTS`, `EXPERT_WEIGHTS`, `BEGINNER_WEIGHTS`. `pipCount`, `blots`, `blotExposure`, `pointsHeld`, `homeBoardPoints`, `primeLength`, `barPenalty`, `keyPoints`, `backCheckers`, `racePosition`, `containment`, `builders`, `effectivePipCount`, `closeoutProximity`, `evaluatePosition`, `cubeWinChance`. |
| `beginner.ts`         | `beginnerStrategy` singleton.                                                                                                                                                                                                                                                                                                           |
| `intermediate.ts`     | `intermediateStrategy` singleton.                                                                                                                                                                                                                                                                                                       |
| `expert.ts`           | `expertStrategy` singleton.                                                                                                                                                                                                                                                                                                             |
| `expertPlus.ts`       | `expertPlusStrategy` singleton (2-ply expectimax tier).                                                                                                                                                                                                                                                                                 |
| `expertPlusConfig.ts` | Tuneable constants for the `expert-plus` evaluator (ADR-0025).                                                                                                                                                                                                                                                                          |
| `registry.ts`         | `registerStrategy`, `unregisterStrategy`, `getStrategy`, `getStrategyOrThrow`, `allRegisteredStrategies`, `allRegisteredIds`.                                                                                                                                                                                                           |
| `tournament.ts`       | Headless engine-vs-engine match driver used by `scripts/tournament.ts`.                                                                                                                                                                                                                                                                 |
| `index.ts`            | Re-exports of the above. `strategyById(id): AIStrategy`. `ALL_STRATEGY_IDS`.                                                                                                                                                                                                                                                            |

## Files in this directory

- **`strategy.ts`** — the `AIStrategy` interface (including the `shouldOfferDouble` / `shouldAcceptDouble` cube methods), `AIStrategyContext`, `AICubeContext`, `AIStrategyId` union, and the `deterministicShuffle` helper.
- **`heuristics.ts`** — the shared evaluation primitives. Each function is `(board, side) => number` (or boolean for `racePosition`). `evaluatePosition` is the linear combination strategies maximise; `cubeWinChance` backs the ADR-0021 cube decisions; `containment`, `builders`, `effectivePipCount`, and `closeoutProximity` were added for `expert-plus`.
- **`beginner.ts`** — top-50% with bias toward the front (best-of-two sample). Uses `BEGINNER_WEIGHTS`, which zero blot exposure to model "often leaves checkers hanging" per PRD §3.2.
- **`intermediate.ts`** — pick #1 70% / #2 20% / #3 10%, single uniform draw. Uses `DEFAULT_WEIGHTS` (full positional heuristic).
- **`expert.ts`** — pick #1 95% / #2 5%. Uses `EXPERT_WEIGHTS` (tighter blot weighting, more home-board emphasis).
- **`expertPlus.ts`** — the `expert-plus` tier: 2-ply expectimax over a richer evaluator (ADR-0025). Constants live in `expertPlusConfig.ts`.
- **`expertPlusConfig.ts`** — tuneable constants for the `expert-plus` evaluator.
- **`registry.ts`** — the small strategy registry (register / look up by id). Built-ins self-register on first import of `index.ts`; tournament-only engines register dynamically.
- **`tournament.ts`** — headless engine-vs-engine match driver (full match play with cube + Crawford) used by `npm run tournament`.
- **`index.ts`** — public exports + `strategyById`; registers the four built-ins.

## How the AI gets called

The AI driver lives in `src/ui/GameProvider.tsx` (lines ~119–203). It fires when `sideToMove !== humanSide`, rolls dice, calls `legalTurnPlays(board, side, dice)` for the full enumeration, and dispatches the chosen play's moves through `MoveChecker`. The strategy's only entry point is `chooseTurnPlay`.

## Where to look next

- For "how do I add a new AI strategy?", see `docs/extending.md`.
- For the design rationale on randomisation per level, see `docs/decisions/0007-ai-and-turn-lifecycle.md`.
