# `src/ai/` — AI strategies

The Strategy pattern: each difficulty level is its own class implementing the `AIStrategy` interface. New strategies (e.g., a future `expertPlus`) can be added without modifying existing ones.

## Invariants

- **Pure module.** No DOM, no React, no `localStorage`, no `window`. ESLint blocks `react`, `react-dom`, `../ui/*`, and the global `window`/`document`/`localStorage` here.
- **The AI cannot cheat.** Strategies receive only `(legalPlays, context)` where `context = { board, side, dice, rng }`. They cannot peek at future dice rolls; they cannot fabricate moves. The "cannot cheat" property is enforced structurally — see [`docs/architecture.md`](../../docs/architecture.md#the-ai-cannot-cheat-property).
- **Determinism.** All randomness comes through `context.rng` (`src/dice/rng.ts`). Tests pass `seededRng(N)` so strategy decisions are reproducible per seed.

## Public API summary

| File              | Exports                                                                                                                                                                                                              |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `strategy.ts`     | `AIStrategy`, `AIStrategyId`, `AIStrategyContext` interfaces. `deterministicShuffle(items, rng)`.                                                                                                                    |
| `heuristics.ts`   | `EvaluationWeights`, `DEFAULT_WEIGHTS`, `EXPERT_WEIGHTS`, `BEGINNER_WEIGHTS`. `pipCount`, `blots`, `blotExposure`, `pointsHeld`, `homeBoardPoints`, `primeLength`, `barPenalty`, `racePosition`, `evaluatePosition`. |
| `beginner.ts`     | `beginnerStrategy` singleton.                                                                                                                                                                                        |
| `intermediate.ts` | `intermediateStrategy` singleton.                                                                                                                                                                                    |
| `expert.ts`       | `expertStrategy` singleton.                                                                                                                                                                                          |
| `index.ts`        | Re-exports of the above. `strategyById(id): AIStrategy`. `ALL_STRATEGY_IDS`.                                                                                                                                         |

## Files in this directory

- **`strategy.ts`** — the `AIStrategy` interface, `AIStrategyContext`, `AIStrategyId` union, and the `deterministicShuffle` helper.
- **`heuristics.ts`** — the shared evaluation primitives. Each function is `(board, side) => number` (or boolean for `racePosition`). `evaluatePosition` is the linear combination strategies maximise.
- **`beginner.ts`** — top-50% with bias toward the front (best-of-two sample). Uses `BEGINNER_WEIGHTS`, which zero blot exposure to model "often leaves checkers hanging" per PRD §3.2.
- **`intermediate.ts`** — pick #1 70% / #2 20% / #3 10%, single uniform draw. Uses `DEFAULT_WEIGHTS` (full positional heuristic).
- **`expert.ts`** — pick #1 95% / #2 5%. Uses `EXPERT_WEIGHTS` (tighter blot weighting, more home-board emphasis).
- **`index.ts`** — public exports + `strategyById`.

## How the AI gets called

The AI driver lives in `src/ui/GameProvider.tsx` (lines ~119–203). It fires when `sideToMove !== humanSide`, rolls dice, calls `legalTurnPlays(board, side, dice)` for the full enumeration, and dispatches the chosen play's moves through `MoveChecker`. The strategy's only entry point is `chooseTurnPlay`.

## Where to look next

- For "how do I add a new AI strategy?", see `docs/extending.md`.
- For the design rationale on randomisation per level, see `docs/decisions/0007-ai-and-turn-lifecycle.md`.
