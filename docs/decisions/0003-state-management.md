# ADR-0003: State management — `useReducer` + Context

- **Date:** 2026-05-09
- **Status:** Accepted
- **Sprint:** 2 (Walking skeleton)

## Context

Sprint 2 needs an in-memory model of game state (board, dice, side-to-move,
selection) that the SVG board can read from and the pointer-event handler
can dispatch into. The PRD/plan suggested either `useReducer` + Context or
Zustand.

Constraints:

1. **Pure-modules invariant (CLAUDE.md #1).** `src/state/` must contain no
   React, no DOM, no `localStorage`. Whatever store we pick must be
   layered: a pure reducer (Sprint 2) plus a thin React-binding shim.
2. **Injectable RNG (CLAUDE.md #5).** The reducer must accept the RNG as a
   parameter so tests are deterministic. The store wrapper is the place
   where the production RNG (`cryptoRng`) is bound.
3. **Persistence.** Save after every state change to `localStorage`,
   schema-versioned. Load on startup.
4. **Tests.** The reducer must be testable in isolation (no React render
   needed for state-machine assertions).

## Decision

Use **`useReducer` + a single React Context** (`GameProvider`), with the
reducer itself living as a pure function in `src/state/game.ts`.

Concretely:

- `src/state/game.ts` exports `reduce(state, action, rng)` — a pure
  function with no React imports. Tests call it directly with a
  `seededRng(...)` for determinism.
- `src/ui/GameProvider.tsx` wraps the pure reducer in a React `useReducer`
  (closing over a stable RNG ref so the reducer's signature stays
  3-argument while React's expects 2). It also handles the persistence
  bridge: on mount it calls `loadGame(storage)`, and on every state
  change it calls `saveGame(state, storage)`.
- The provider exposes `useGameState()` and `useGameDispatch()` hooks.
  Both throw when used outside the provider so missing setup is loud.

## Alternatives considered

1. **Zustand.** Smaller boilerplate at the call site, built-in selector
   memoisation, and an external store would let consumers avoid Context
   re-renders. **Rejected for Sprint 2 because:**
   - It pulls in a runtime dependency for a problem React already solves
     adequately at this scale.
   - Its idiomatic API blurs the pure-reducer / React-binding boundary.
     Keeping a hand-written pure `reduce()` makes the architectural
     invariant ("`src/state/` imports nothing React-shaped") trivial to
     enforce — ESLint already pins it down.
   - Re-render scope can be tightened later (split state/dispatch
     contexts; selector hooks) without changing the underlying state
     shape.

2. **Redux Toolkit.** Heavier than zustand for an SPA with one store;
   strong devtools support but no offsetting need at Phase 1 scale.

3. **Plain `useState` lifted to `App`.** Untyped action set, no clean
   reducer-tested model, would not pass the "pure module is testable"
   bar.

## Consequences

- The state-management dependency footprint stays at zero — only React.
- Tests cover the reducer with a seeded RNG; component tests cover the
  React binding. Two tiers, no leaks.
- The `selection` field lives in `GameState` (not component-local
  `useState`) so the reducer can implement "tap-source-twice cancels"
  without UI logic. Sprint 3 may revisit this if legal-destination
  highlighting needs to share local UI state.
- Re-render granularity is "the entire `<Board />` re-renders on any
  state change". For a 24-point SVG that's cheap; if Sprint 9 profiling
  finds frame drops, the fix is to split the context or memoise the
  Point children. Logged here for that day.
- Switching to Zustand later is mechanical (replace the provider, leave
  the pure reducer in place). The pure-reducer-then-binding split is the
  reason that switch would be cheap.
