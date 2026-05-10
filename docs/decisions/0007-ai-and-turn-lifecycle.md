# ADR-0007: AI strategies, turn lifecycle, and schema v3 → v4

- **Date:** 2026-05-09
- **Status:** Accepted
- **Sprint:** 6 (AI strategies and turn lifecycle)

## Context

Sprint 6 introduces three AI difficulty levels behind a common
`AIStrategy` interface, plus the turn-lifecycle controls (Done /
Undo / Reset Turn) needed for a human to actually play full turns
against a computer opponent. Several non-trivial calls had to be made.

## Decisions

### 1. Strategy randomisation distributions

Per PRD §3.2, each level has a documented "pick from top N" rule. The
exact distributions chosen:

- **Beginner.** Score every legal play with `BEGINNER_WEIGHTS`
  (`blot = 0`, `blotExposure = 0`, low pointing weights, full pip and
  bar penalties). Sort desc by score. Take the top 50% (`ceil(n/2)`,
  always at least one entry). Sample one entry by drawing two random
  indices in `[0, topHalf.length)` and keeping the smaller — a
  "best-of-two" sample biased toward the better half. With uniform
  draws the chosen index has probability `(2*(N-k) - 1) / N²`,
  monotonically decreasing in `k`. This satisfies "heavy
  randomisation" within the top half while never falling below the
  median.

- **Intermediate.** Full-heuristic ranking with `DEFAULT_WEIGHTS`. One
  uniform draw in `[0, 100)`:
  - `< 70`: pick #1
  - `[70, 90)`: pick #2
  - `[90, 100)`: pick #3

  Clamped to the actual list length (so a 2-play list never reaches
  #3). Sums to 100%.

- **Expert.** Full-heuristic ranking with `EXPERT_WEIGHTS` (tighter
  blot-exposure weight, more home-board emphasis). One uniform draw
  in `[0, 100)`:
  - `< 95`: pick #1
  - `[95, 100)`: pick #2

  Same clamping. Sums to 100%.

The percentages are constants in the strategy modules — explicitly
not in a settings panel for Sprint 6, but trivially extractable in
Sprint 8 when settings UI lands.

### 2. Rng injection point

Strategies receive an `Rng` (from `src/dice/rng.ts`) via the
`AIStrategyContext` argument to `chooseTurnPlay`. The same `Rng` the
dice subsystem uses — there is exactly one randomness interface in
the project. Tests pass `seededRng(N)` directly into the context for
determinism.

The wiring layer in `src/ui/GameProvider.tsx` is the single call
site that constructs the context — it pulls the `Rng` ref from the
provider's `rngRef` (the same one used by the reducer). Strategies
have no other route to the RNG: the strategy module imports nothing
from `src/dice/rng.ts` outside the `Rng` _type_.

### 3. "AI cannot cheat" — structural enforcement

The rules engine enumerates legal turn-plays (`legalTurnPlays`). The
provider hook computes that list and passes it to the strategy along
with the current board, side, and dice. The strategy's job is to
return ONE entry from the list. The provider then dispatches each of
that play's `moves` through the standard `MoveChecker` reducer path
the human uses — there is no AI-only side channel. Concretely:

- `AIStrategy.chooseTurnPlay` has signature
  `(legalPlays, context) => TurnPlay`. It cannot fabricate moves.
- The strategy's only randomness source is `context.rng`, the same
  injected `Rng` used by `rollDice`. It cannot peek at future rolls
  because the dice for the _current_ turn are already fixed before
  the strategy is invoked, and there is no mechanism to roll ahead.
- The rules engine is read-only from the strategy's perspective: no
  function in `src/ai/` mutates a `Board`, and TypeScript's `readonly`
  on `Board.points` etc. prevents accidental mutation.
- The `MoveChecker` reducer path runs `applySingleMove` from
  `rules/turnPlay.ts` for every move regardless of who issued it, so
  the AI is bound by the same hit/bar/bear-off semantics as the
  human.
- ESLint's `no-restricted-imports` block on `src/ai/**` (already in
  `eslint.config.js`) prevents the AI from reaching into `src/ui/`,
  React, or `localStorage`.

If, during future work, someone wants to give the AI access to
something not in the public rules-engine API — log it and refactor
the rules engine, don't carve out an AI-only escape hatch.

### 4. In-flight history is **persisted** (schema v4)

The brief offered two options for the new in-flight `turnSnapshots`
field: (a) persist alongside the rest of the state, bumping the
schema, or (b) keep ephemeral in memory so a refresh restarts the
turn from the rolled state.

We chose **persist** because:

- PRD §3.7 says "closing and reopening the tab resumes exactly where
  the player left off". Discarding the in-flight history violates the
  letter of that.
- The serialised cost is tiny — a few snapshots per turn, each a
  Board (a 25-element array) plus a small dice array. Well under 1KB.
- The schema bump cost is the same either way: adding `humanSide` and
  `aiDifficulty` already requires v3 → v4. Adding `turnSnapshots`
  costs nothing extra.

`loadGame` discards v3 saves on mismatch (the existing behaviour),
so no migration is needed.

### 5. Schema bump v3 → v4 — full additions

Added fields:

- `humanSide: 'white' | 'black'` — default `'white'`. Settings-level.
- `aiDifficulty: 'beginner' | 'intermediate' | 'expert'` — default
  `'intermediate'`. Settings-level.
- `diceRemaining: ReadonlyArray<DieValue>` — die values still to be
  consumed this turn. Empty when no dice rolled or all played.
  Doubles produce four entries; mixed dice produce two.
- `turnSnapshots: ReadonlyArray<TurnSnapshot>` — stack of
  `{board, diceRemaining}` snapshots. Index 0 is the start-of-turn
  snapshot (set by `RollDice`); each `MoveChecker` pushes a new
  entry; `UndoMove` pops; `ResetTurn` truncates to `[snapshots[0]]`;
  `EndTurn` clears entirely.

The shape gate (`isPlainGameStateShape` in `persistence.ts`) was
extended to require all four fields with reasonable type checks.
Invalid blobs (e.g., `humanSide: 'red'`) yield `null` from `loadGame`,
the documented mismatch behaviour.

### 6. Per-die dice tracking — the source of truth

Pre-Sprint-6, the reducer treated `state.dice` as "all rolled values
always available" and re-checked `isLegalMove` with both die values
on every `MoveChecker`. That made it possible (in theory) to play the
same die twice. Sprint 6 introduces `diceRemaining` as the
authoritative array of die values still to be consumed. Each
successful `MoveChecker` removes one matching die.

The legacy helper `remainingDieValues(dice)` is preserved (and tested)
for its existing call sites that pass a `Dice | null`, but new call
sites read `state.diceRemaining` directly. The `Board.tsx`
legal-destination highlight was updated to use `diceRemaining` so the
UI reflects the truncating set.

### 7. EndTurn gating — single-move legality, not full turn-play search

`canExtendTurn` checks whether `legalMoves` returns at least one
entry. The fuller test (`legalTurnPlays`) is exposed for tests via
`hasLegalPlayFromCurrent` but not used in the gate, because by the
time the player has committed a partial play, the must-use-max-dice
filter has already fired at the start of the turn — single-die
legality from the current board is sufficient to know whether the
player can keep playing.

### 8. AI driver lives in `src/ui/GameProvider.tsx`

The AI side effect is one `useEffect` in the provider. Triggered by
changes to `state.sideToMove`, `state.dice`, `state.humanSide`,
`state.gameResult`, and `state.aiDifficulty`. Logic:

1. If it isn't the AI's turn, return.
2. If `dice === null`, dispatch `RollDice` and let React re-fire the
   effect.
3. Otherwise, compute `legalTurnPlays`, run the strategy, and
   dispatch each `MoveChecker` followed by `EndTurn` on a `setTimeout`
   chain. The default delay between moves is 250 ms (PRD-spec'd
   "human can see the play unfold"); tests pass `aiMoveDelayMs={0}`.

A guard ref (`aiInFlightRef`) prevents re-entry when state changes
unrelated to the AI's turn fire the effect.

The effect intentionally excludes `state.board` from its dep list:
the board changes after every dispatched `MoveChecker`, but the
strategy already chose its full play before any of those dispatches
fired. Re-running the effect on each board change would queue
duplicate strategies. The `aiInFlightRef` guard backs this up.

### 9. Forced-move auto-play deferred to Sprint 8

The PRD's "auto-play forced moves with brief animation" is _not_
implemented in Sprint 6. The lifecycle works without it; adding
auto-play here would entangle with the in-flight snapshot logic. The
brief explicitly permitted deferring to Sprint 8.

### 10. Selection guard on `SelectSource`, no guard on `MoveChecker`

The reducer rejects `SelectSource` when `sideToMove !== humanSide`.
But `MoveChecker` is **not** gated at the reducer — both the human
and the AI dispatch it. The UI layer (`Board.tsx` `handlePointerDown`)
ignores pointer events on the AI's turn, so a human can never
trigger `MoveChecker` while it isn't their turn. The AI hook is the
only other call site.

This split is deliberate: gating `MoveChecker` would require
distinguishing "human-issued" from "AI-issued" actions at the
reducer level, which would require either a privileged channel or a
stateful flag — both more complex than the UI-layer guard. The
"AI cannot cheat" invariant is unaffected because the AI cannot
issue a `MoveChecker` outside of `chooseTurnPlay`'s output anyway.

## Consequences

- `src/ai/` is new — strategy.ts, heuristics.ts, beginner.ts,
  intermediate.ts, expert.ts, index.ts. ESLint's
  `no-restricted-imports` rule on the `src/ai/**` glob (already
  configured in `eslint.config.js`) keeps the module pure.
- `src/state/game.ts` schema bumped to v4 with four new fields.
- `src/state/persistence.ts` shape gate extended.
- `src/ui/GameProvider.tsx` runs the AI driver effect.
- `src/ui/Controls.tsx` adds Done / Undo / Reset Turn / difficulty
  selector buttons.
- `src/ui/Board.tsx` ignores pointer events when it isn't the
  human's turn; reads `state.diceRemaining` for legal-target
  highlighting.
- Test fixtures: `tests/fixtures/state.ts` adds `withRolledDice` for
  building post-roll states with the correct `diceRemaining` and
  start-of-turn snapshot.
- 86 new test cases (heuristics, strategies, lifecycle, AI driver,
  e2e). Coverage 98.1% overall, 100% on `src/ai/`, 99.57% on
  `src/rules/`, 96% on `src/dice/`, 98.07% on `src/state/`.
