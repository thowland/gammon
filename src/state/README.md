# `src/state/` — reducer, persistence, settings, stats

The pure state layer. The reducer transforms `(state, action, rng)` into a new state. Persistence serialises the state to a `StorageLike` handle injected by the UI.

## Invariants

- **Pure module.** No DOM, no React, no global `localStorage`/`window`/`document`. ESLint blocks all of those here.
- **Reducer is `(state, action, rng) -> state`.** The RNG is the only side-channel and is passed in explicitly so tests are deterministic.
- **Persistence injects its `Storage` via interface.** `state/persistence.ts` does not reach for `localStorage` itself — the UI passes `globalThis.localStorage` (or an in-memory fake in tests).

## Public API summary

| File             | Exports                                                                                                                                                                                                                                                      |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `game.ts`        | `GameState`, `GameAction`, `TurnSnapshot` interfaces. `SCHEMA_VERSION`, `DEFAULT_MATCH_TARGET` constants. `initialGameState()`, `reduce(state, action, rng)`. Helpers: `canExtendTurn`, `sideHasCheckerAt`, `remainingDieValues`, `hasLegalPlayFromCurrent`. |
| `persistence.ts` | `StorageLike` interface. `STORAGE_KEY` constant. `saveGame`, `loadGame`, `clearSavedGame`.                                                                                                                                                                   |
| `settings.ts`    | `Theme`, `Settings` types. `defaultSettings()`, `isSettings(v)`.                                                                                                                                                                                             |
| `stats.ts`       | `DifficultyStats`, `Stats` types. `emptyStats()`, `applyGameResultToStats`, `isStats(v)`.                                                                                                                                                                    |

## Files in this directory

- **`game.ts`** — the reducer. Sprint-by-sprint history of additions in the file's own header comment. `reduce` accepts every action defined in `GameAction` and returns the new `GameState`. Pure: identical inputs produce identical outputs.
- **`persistence.ts`** — `saveGame(state, storage)` / `loadGame(storage)`. Uses `JSON.stringify`/`parse`. Schema-versioned via `SCHEMA_VERSION`; mismatched versions return `null` so the caller falls back to `initialGameState()`. The `isPlainGameStateShape` gate is a lightweight structural check that defends against weird blobs from a different app on the same origin.
- **`settings.ts`** — toggleable user preferences. The literal `Theme = 'traditional'` pins Phase 1 to one theme; Phase 3 widens.
- **`stats.ts`** — per-difficulty totals (games, wins, points-for-human, points-for-AI). Updated automatically when a game finishes; reset via `ResetStats` action.

## Schema version history

`SCHEMA_VERSION` is currently **6**. The block above the export in `game.ts` lists what each version added:

- v1 (Sprint 2): board, sideToMove, dice, selection.
- v2 (Sprint 4): adds `lastTurnDanced`.
- v3 (Sprint 5): adds `gameResult`.
- v4 (Sprint 6): adds `humanSide`, `aiDifficulty`, `diceRemaining`, `turnSnapshots`.
- v5 (Sprint 7): adds `match`.
- v6 (Sprint 8): adds `settings`, `stats`, `moveLog`, `previousDice`, `turnMoves`, `turnHits`.

Migration policy: on version mismatch, discard and start fresh. See [`docs/architecture.md`](../../docs/architecture.md#persistence-model) for the rationale.

## Where to look next

- For "how do I bump the persistence schema?" see `docs/extending.md`.
- For the data flow of one human turn through the reducer, see [`docs/architecture.md`](../../docs/architecture.md#data-flow-for-a-single-human-turn).
