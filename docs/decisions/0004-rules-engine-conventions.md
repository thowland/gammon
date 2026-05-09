# ADR-0004: Rules engine conventions — direction, illegal-move surfacing, forced higher die

- **Date:** 2026-05-09
- **Status:** Accepted
- **Sprint:** 3 (Legal movement and bar entry)

## Context

Sprint 3 introduces `src/rules/moves.ts` — the per-die legal-move
generator — and integrates it into `state/game.ts` so the reducer
rejects illegal moves. Three smaller calls had to be made en route:

1. **Direction convention** — which side moves which way?
2. **Illegal-move surfacing** — what does the reducer return when a
   `MoveChecker` action is illegal: an unchanged state, an error
   field, or a thrown exception?
3. **Forced higher die** scope — Sprint 3 plan calls for a "per-die
   simpler version" of the rule. What does that actually mean,
   versus the full turn-level form Sprint 4 will add?

## Decisions

### 1. White moves 24 → 1; black moves 1 → 24

This convention was already implicit in the Sprint 2 starting-position
layout (`src/rules/board.ts` STARTING_LAYOUT). Sprint 3 codifies it
explicitly in `rules/moves.ts` via the `DIRECTION` table:

```ts
DIRECTION = { white: -1, black: +1 };
```

A white checker on point `p` advances to `p - die`. A black checker on
`p` advances to `p + die`. White's home board is points 1..6; black's
home board is 19..24. Bar re-entry follows the same rule: white enters
from the bar onto `25 - die` (so a 1 enters on 24, a 6 on 19); black
enters onto `die` directly.

This keeps the on-disk and on-screen convention identical: when the
board is rendered (per the layout in `src/ui/layout.ts`), white pieces
visibly travel from the top-right quadrant towards the bottom-right
home board, mirroring the printed convention used in most backgammon
diagrams.

**Alternative considered:** flipping black to also play 24 → 1, with a
"perspective" transform at render time. Rejected because it would
require parallel direction logic for every rule (movement, bar entry,
bear-off) and an extra layer of mental translation when reading test
fixtures against textbook positions.

### 2. Illegal `MoveChecker` is a silent no-op (state unchanged)

Three options were on the table:

- (a) Return `state` unchanged, possibly with `selection` cleared.
- (b) Add an `error` (or `lastIllegalAction`) field to `GameState`,
  shown by the UI as a transient toast.
- (c) Throw from the reducer.

We chose **(a)** with the small twist that any _prior_ `selection` is
cleared so the UI returns to a neutral state on the click. Rationale:

- The UI already consults `legalDestinationsFrom` to highlight only
  legal targets. A user can still click an illegal target if they're
  determined (the highlight is visual, not a hit-test gate), and we
  treat that drop as "snap back" — the prevailing convention for
  drag-and-drop interactions.
- Reducer-level errors are friction-y. The reducer is consumed by both
  React state (where surfacing errors needs UI plumbing) and
  potentially the AI in Sprint 6 (which calls the public rules API
  _first_ and never dispatches illegal actions). An error path in the
  reducer would be dead code for the AI and noisy for the human.
- Throwing from a reducer breaks `useReducer`'s contract; React would
  unmount the offending tree, which is not the desired UX.

If Sprint 8 finds a need for surfaced errors (e.g. a screen-reader
announcement of "illegal move"), we'll add a transient `notice` field
to `GameState`. That's a small additive change.

### 3. Forced higher die — per-die form

The Sprint 3 plan calls for a "simpler per-die version" of the
forced-higher-die rule and explicitly defers the full turn-level form
to Sprint 4. The per-die form we landed on:

- `legalMoves(board, side, dice)` returns one entry per
  `(source, die)` pair whose destination is a legal landing point.
- If only one of the two distinct dice is playable from the _current_
  position, the returned list contains entries for that die only —
  the reducer is therefore forced to consume that die first.
- If both dice are independently playable, both die values appear in
  the list and the player picks.

This is _trivially correct_ for the per-die view because every entry
is independently legal. The full-turn rule ("when only one die's
worth of pips is playable across the entire turn, the higher die must
be played") requires the recursive turn-play search Sprint 4 will
build; without that search there's no notion of "the entire turn".

We added a stub `applyForcedHigherDie` during exploration and removed
it before commit because it would have been a no-op given how
`legalMoves` is constructed. Keeping the function dead-but-named would
have invited confusion during Sprint 4 about what enforcement happens
where.

## Consequences

- The rules engine is small enough to keep at 100% line coverage. It
  consists of `barEntryMoves`, `pointMoves`, three predicates
  (`ownedAt`, `isBlocked`, `barEntryDestination`/`pointDestination`),
  and three public exports (`legalMoves`, `legalDestinationsFrom`,
  `isLegalMove` plus `dieForMove`).
- The reducer's `MoveChecker` clause is now a four-line check. The UI
  bears slightly more responsibility — it computes
  `legalDestinationsFrom` for highlighting — but that's the right
  layer for it.
- Sprint 4's turn-play search will:
  - Add `'off'` as a real destination (bear-off).
  - Wire dice consumption (an active `remainingDice: DieValue[]`
    field in `GameState`).
  - Implement the turn-level higher-die rule via a recursive search
    over both dice orderings.
  - Add hit semantics on top of the "blot landing is allowed" path.
- The on-disk schema (`SCHEMA_VERSION = 1`) has not changed — the
  `dice` field is still a `Dice | null`. Sprint 4 may bump the schema
  when adding `remainingDice`.
- Test fixtures live under `tests/fixtures/positions.ts` and are
  designed to be reused by Sprints 4-6.
