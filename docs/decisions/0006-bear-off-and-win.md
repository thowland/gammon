# ADR-0006: Bear-off API placement, win classification, and the (temporary) human-plays-white convention

- **Date:** 2026-05-09
- **Status:** Accepted
- **Sprint:** 5 (Bear-off and win conditions)

## Context

Sprint 5 introduces three things:

1. Bear-off legality and per-die move generation, including the
   standard backgammon overshoot rule.
2. Win detection plus result classification (normal / gammon /
   backgammon).
3. A minimal game-over panel that displays the result and offers a
   New Game button.

Several non-trivial calls had to be made.

## Decisions

### 1. Bear-off lives in its own module (`src/rules/bearOff.ts`)

The Sprint 5 brief offered two API placements: extend `moves.ts`/
`turnPlay.ts` in place, or pull bear-off into a new module. We chose
the new-module path:

- `bearOff.ts` exports `canBearOff`, `bearOffMoves`, and
  `bearOffDestinationsFrom`. The first two are the brief's required
  public API; the third mirrors `legalDestinationsFrom` from
  `moves.ts` for UI symmetry, even though the only legal "destination"
  is the literal string `'off'`.
- `moves.ts#legalMoves` calls `bearOffMoves` after the existing
  bar-priority and point-move branches, concatenating the results.
  When `canBearOff` is false (the common case mid-game), the
  generator is a cheap early-out (`return []`).
- The Sprint 4 turn-play search in `turnPlay.ts` did not need
  changes: it consumes `legalMoves` and treats `'off'` as just
  another `Position`, so bear-off plays appear in `legalTurnPlays`
  automatically.

**Alternatives considered.** Inlining the bear-off rule into
`pointDestination` and letting it return `'off'` would have kept
everything in one file, but the overshoot rule needs board-wide
context (the highest occupied home-board point), which
`pointDestination` deliberately avoids. Pulling that context into
`pointDestination` would have widened its contract.

**Consequence.** A small amount of duplication: `bearOff.ts` has its
own `distinctDice` helper rather than importing the `moves.ts`
internal one. The two are kept in sync by code review; the alternative
(promoting the helper to a shared module) felt premature for a
6-line function.

### 2. Overshoot rule — exact-match first, then highest-occupied-only

The bear-off generator walks home-board points in pip-distance order
and applies, per (point, die):

- `dist === die` -> exact-match bear-off (always legal).
- `dist < die` -> overshoot bear-off, **only if** the point is the
  highest-occupied home-board point. This implements the standard
  backgammon rule: a die that overshoots is wasted on the highest
  remaining checker, never used to "skip ahead" past a higher one.
- `dist > die` -> never a bear-off (the die can be used as a regular
  within-home-board move via `pointDestination`).

The point with `dist === die` and a die strictly less than the
highest-occupied point's distance is therefore not a bear-off — it's
a within-home move. That distinction is preserved at the API level:
`bearOffMoves` produces only `to: 'off'` entries; `pointMoves`
produces only `to: PointIndex` entries; both feed into `legalMoves`.

### 3. Win classification — pure board inspection in `rules/win.ts`

`checkGameOver(board: Board): GameResult | null` lives in a new
`src/rules/win.ts` module. It inspects the board only — no dice, no
side-to-move, no game state — and returns:

- `null` if neither side has 15 borne off,
- a `GameResult` with `winner`, `loser`, `type`, and `points` when
  some side has 15 borne off.

Classification rule (per PRD §3.1 and the brief):

- Normal (1 pt) iff loser has any borne off.
- Backgammon (3 pt) iff loser has 0 borne off AND has at least one
  checker on the bar OR in the winner's home board.
- Gammon (2 pt) otherwise (loser has 0 borne off and is not in
  backgammon territory).

The "any off => normal" check happens **first** so a position with
the loser holding 1 borne off plus a checker on the bar still scores
as a normal win — which matches the standard rule.

### 4. Schema bump v2 -> v3

Adding `gameResult: GameResult | null` to `GameState` extends the
persisted shape. Per CLAUDE.md invariant 6, `loadGame` already
discards mismatched-schema saves, so v2 saves are silently dropped on
upgrade and the user starts a fresh game. No production users yet —
the project is pre-release — so this is acceptable.

The persistence shape gate (`isPlainGameStateShape`) was also
extended to require `'gameResult' in o`. As with Sprint 4, even
though the version gate already discards v2 blobs, keeping the shape
gate honest avoids silent acceptance if a corrupted v3 blob lands
without the field.

### 5. Game-over flow — locked state, not a separate top-level type

`GameState` keeps its existing shape and adds a single nullable
field. The reducer:

- Rejects `RollDice` and `MoveChecker` when `gameResult !== null`
  (returns the current state by reference).
- Runs `checkGameOver` after every successful `MoveChecker` and
  stamps the result.
- `NewGame` continues to reset the entire state via
  `initialGameState()`, which puts `gameResult` back to `null`.

**Alternative considered.** A discriminated-union top-level state
(`{ kind: 'in-progress', ... } | { kind: 'game-over', result, ... }`)
would have made invalid actions impossible to dispatch type-checked.
We rejected it because the existing GameState shape is already used
heavily across components, the reducer guards are a small handful of
lines, and Sprint 7 is going to add match scoring on top — better to
do the union refactor (if at all) when the match flow lands and the
"game over but match not over" case is real.

### 6. Game-over UI — `GameOverPanel` component, no modal library

Sprint 8 will polish all UI. For Sprint 5 the panel is a plain `<div>`
with a headline, a detail line, and a New Game button — no modal
overlay, no focus trap, no animation. Tests assert on `data-testid`
hooks and `data-result-type` / `data-points` / `data-winner`
attributes rather than visual styles, which keeps the component
swappable when Sprint 8 replaces it.

### 7. Temporary "human plays white, AI plays black" convention

The brief calls out that the AI lifecycle lands in Sprint 6, but the
Sprint 5 panel needs to say "You won!" or "You lost." We adopt the
convention **the human plays white, the AI plays black** for now.
The convention is encoded as a `const humanSide = 'white' as const`
in `GameOverPanel.tsx` so a single edit (or, in Sprint 6, a settings
read) flips it.

**Alternative considered.** A neutral phrasing like "White won." /
"Black won." — rejected because it loses the "you" framing the brief
asks for, and because the convention will be settable in Sprint 6
(probably via a settings panel or a side-selection screen) so the
hard-coded value is straightforward to thread through.

## Consequences

- `src/rules/bearOff.ts` (new) — pure module, no UI / DOM / RNG. ~200
  lines including TSDoc. Currently at 97.89% line coverage (the two
  defensive guards in `highestOccupiedHomePoint` for the "no home
  point occupied" path are unreachable through the public API once
  `canBearOff` is true; covered by a dedicated edge-case test).
- `src/rules/win.ts` (new) — pure module, 100% coverage.
- `src/state/game.ts` — extended with `gameResult` and the lock
  guards. Schema bumped to 3.
- `src/state/persistence.ts` — shape gate extended for v3.
- `src/ui/GameOverPanel.tsx` (new) — minimal panel component. 100%
  coverage. Sprint 8 will polish.
- `tests/fixtures/positions.ts` — extended with seven new fixtures
  (READY_TO_BEAR_OFF, BEAR_OFF_OVERSHOOT, NEAR_WIN, GAMMON, two
  flavours of BACKGAMMON, plus a black mirror and edge-case
  HOME_WITH_BAR_CHECKER / NEARLY_HOME).
- `tests/e2e/board.spec.ts` — schema constant bumped to 3, seedState
  extended to set `gameResult: null`, plus a new test that bears off
  the 15th white checker, verifies the panel, and clicks New Game.
- The reducer in `state/game.ts` no longer has any code path that
  produces a `gameResult` other than via `checkGameOver`. AI
  difficulty (Sprint 6) and match scoring (Sprint 7) will both
  consume `GameResult` directly without modifying the rules engine.
