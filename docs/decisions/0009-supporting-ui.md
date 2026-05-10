# ADR-0009: Sprint 8 — supporting UI elements (notation, settings, stats, Show Moves, Resign, schema v6)

- **Date:** 2026-05-09
- **Status:** Accepted
- **Sprint:** 8 (Supporting UI)

## Context

Sprint 8 builds out every around-the-board UI element specified in
PRD §3.6 on top of the playable game delivered by Sprints 1-7. This
ADR records the non-trivial design choices made along the way.

## Decisions

### 1. Notation convention (bar / off / hit / doubles / no-play)

`src/rules/notation.ts` was a Sprint 2 stub; populated this sprint.
The choices mirror the conventions used in published backgammon
literature and the popular online clients (XG, gnubg):

- **Numbered points** render as their integer (1..24).
- **Bar entry** uses `25` as the source for white (since white plays
  24->1, the bar reads as "the point one past white's start") and
  `0` for black.
- **Bear-off** uses the literal string `Off` as the destination —
  e.g., `6/Off`. We chose `Off` over `off` so the token is visually
  distinct from a numbered point in a list of moves.
- **Hits** append `*` to the destination (e.g., `8/5*`, `25/22*`).
- **Doubles compaction:** consecutive moves with identical
  `(from, to, hit)` tuples are compacted as `from/to(N)` —
  e.g., a double-1 that plays `6/5` four times reads `6/5(4)`.
  Mixed-die plays render moves individually.
- **Empty turn / dance** renders as the literal `(no play)`.
- **Resign** is logged as `(resign)`.

The signature deviates slightly from the brief's suggested shape:

> `notateTurn(beforeBoard: Board, moves: SingleMove[], side: Side, hits: number[]): string`

We dropped `beforeBoard` (unused — notation is purely structural)
and changed `hits: number[]` to `hits: boolean[]` (parallel array
of "did this move hit?" rather than indices). The reducer
accumulates this boolean from `applySingleMove`'s return value
move-by-move; representing it as an index list would force callers
to maintain a separate counter. Functionally equivalent.

### 2. Show Moves rendering — straight SVG lines per representative path

The rules engine already exposes
`distinctLegalEndPositions(board, side, dice)`, which returns one
representative move-path per unique resulting board position. We
render each candidate as a coloured `<g>` containing one straight
`<line>` per `SingleMove` in the path. Arrowheads come from a
single `<defs><marker>` so the per-line SVG is small.

Each candidate gets a distinct hue from an 8-colour palette (cycled
by index). Overlapping arrows from different candidates are
visually distinguishable; they are NOT animated (Sprint 9).

The overlay is rendered inside the `<svg>` board element so it
respects the board's coordinate system (one source of truth for
where points sit). We considered an absolutely-positioned HTML
overlay but the SVG approach reuses `pointGeometry` from
`src/ui/layout.ts` directly.

The `'off'` destination is approximated as the right-side off-tray
centre (white's bear-off). Black bear-offs visually point at the
right tray as well in this Sprint 8 pass — Sprint 9 polish can
route per-side. For an arrow that ends "near the bear-off edge",
the approximation reads correctly in practice.

### 3. Settings shape — `{ pipCountVisible, moveLogVisible, soundEnabled, theme }`

`src/state/settings.ts` is a new pure module exporting `Settings`,
`defaultSettings()`, and `isSettings()` (a runtime shape gate used
by `persistence.ts`). The shape matches PRD §3.6 verbatim.

- `theme` is a literal type (`'traditional'`) — Phase 1 supports
  only that value. Phase 3 widens; the literal type catches
  accidental mid-Phase-1 patches.
- `soundEnabled` defaults to `false` (PRD §3.8: "mute by default").
- The full settings object lives on `GameState` so the existing
  `saveGame` effect persists it for free — no additional
  localStorage key, no separate provider.

Settings survive `NewGame` and `NewMatch` but **do not** survive a
schema mismatch: a v5 save reloaded after Sprint 8 lands is
discarded and the user gets the defaults. This matches the project's
"no migrations" persistence policy (CLAUDE.md invariant 6).

The `SetSetting` action is keyed on `keyof Settings` with a runtime
type-guard for `theme` (must be `'traditional'`) and a `typeof
value === 'boolean'` gate for the others. Defensive — a malformed
caller can't push a string into a boolean field.

### 4. Stats schema — per-difficulty `{ gamesPlayed, gamesWon, pointsForHuman, pointsForAI }`

`src/state/stats.ts` is a new pure module. The shape matches the
brief: per-difficulty bucket containing four counters. The "points
for" pair tracks the sum of `GameResult.points` rather than separate
gammon/backgammon counters — the settings panel renders it as
`H:A points`, which is informative without overloading the panel.

Stats are updated on every game-finishing event (the bear-off
`MoveChecker` that triggers `checkGameOver`, and on `Resign`).
They are reset only by the explicit `ResetStats` action (the
"Reset Stats" button in the settings panel). They survive
`NewGame` and `NewMatch`.

### 5. Move-log accumulation — `turnMoves` + `turnHits` parallel arrays

The notation function takes a list of moves and a parallel list of
hits. The reducer accumulates these in two new fields on
`GameState`:

- `turnMoves: SingleMove[]` — the moves played this turn, in
  turn-order.
- `turnHits: boolean[]` — parallel `true`/`false` for each move.

These are populated by `MoveChecker`, popped by `UndoMove`,
cleared by `ResetTurn`, and flushed into a notation string by
`EndTurn` (or by the game-finishing `MoveChecker`, which folds the
log entry atomically with `gameResult` so the final turn appears
in the log even though `EndTurn` is never dispatched after the
game-over move).

We considered keeping move history in `turnSnapshots` (which already
records boards) but extending each snapshot with the move that
produced it complicated several existing tests; the parallel-array
approach is simpler and lets `Resign` discard the in-flight move
list cleanly without churning the snapshot type.

### 6. Previous dice — promoted on `EndTurn`, preserved across the next roll

A new `previousDice: Dice | null` field captures the most-recently-
rolled pair so the human can see what the AI just rolled even after
the AI's turn ends. Promotion happens in:

- `EndTurn` — `dice` -> `previousDice`.
- The dance branch of `RollDice` — the (about-to-be-cleared)
  rolled dice -> `previousDice` so the human sees the dice that
  caused the dance.
- The game-finishing `MoveChecker` — same promotion as `EndTurn`
  so the post-game state shows the winning roll.

Importantly, `previousDice` is **not** cleared when the next side
rolls. The "previous roll" remains visible while the new dice are
on the board so the human can compare. The DiceTray component only
renders the previous-dice glyph while `dice === null` (after a
turn ends, before the next side rolls), which is the visually
useful window — no setTimeout is needed; React's natural re-render
handles the lifecycle.

### 7. Resign action

Resigning treats the human as conceding a normal-win game (1 point)
to the AI side. Implementation:

- The reducer constructs a synthetic `GameResult` with
  `winner = !humanSide`, `loser = humanSide`, `type: 'normal'`,
  `points: 1`.
- Folds into `match` via `applyGameResult` (same path as a normal
  game-over move).
- Folds into `stats` via `applyGameResultToStats` (so stats reflect
  resigned losses).
- Logs `(resign)` to `moveLog`.
- Clears in-flight turn state (`dice`, `diceRemaining`, `turnSnapshots`,
  `turnMoves`, `turnHits`) so the UI doesn't render stale data
  alongside the game-over panel.

Resigning during the AI's turn is allowed — the human resigns
regardless of whose dice are showing. The game-over panel surfaces
the loss regardless.

### 8. Settings panel UX — modal with backdrop dismissal

The settings panel and the rules-help modal use a common pattern:
fixed backdrop `<div>` with an inner dialog `<div role="dialog"
aria-modal="true">`. Backdrop click and Escape both close.

The backdrop dismissal violates `jsx-a11y/click-events-have-key-events`
because the backdrop has an `onClick` but no keyboard handler; we
suppressed that rule with an explicit comment per occurrence. The
keyboard-equivalent for "dismiss the modal" is Escape, handled in a
`useEffect` `keydown` listener (already wired); a screen-reader user
also has the Close button. Sprint 10's accessibility pass will
revisit this — keyboard users have an equivalent path today; the
lint rule is a stricter UX concern than what Phase 1 needs.

### 9. Difficulty / match-length selectors live in BOTH Controls and Settings

The brief said "your call, document". We kept them in `Controls.tsx`
for quick access (most frequently changed setting) AND added them
to the settings panel for completeness. The two selectors share
the same state via the reducer; flipping one flips the other on
the next render. Tests cover both surfaces.

### 10. App-local UI state — Show Moves / Settings / Help / Resign visibility

These are pure UI concerns (closing a dialog should not be
persisted across reloads), so they live in `useState` inside
`AppShell` rather than in `GameState`. Show Moves auto-hides when
`state.dice === null` (the turn just ended) — a small `useEffect`
watches `state.dice` and resets the flag. This matches the brief:
"Toggle off when the player makes a move".

### 11. Schema v5 -> v6 — added fields

Added five new top-level fields to `GameState`:

- `settings: Settings` — toggleable UI preferences.
- `stats: Stats` — per-difficulty counters.
- `moveLog: string[]` — committed turn notation.
- `previousDice: Dice | null` — most-recent dice for the previous
  side.
- `turnMoves: SingleMove[]` and `turnHits: boolean[]` — in-flight
  move tracking for notation.

`isPlainGameStateShape` (`persistence.ts`) was extended to require
`settings` (via `isSettings`), `stats` (via `isStats`), and
`Array.isArray` checks for the three new arrays. v5 saves are
discarded on load. We did not write a v5 -> v6 migration —
matches the established "discard on schema mismatch" policy.

### 12. Move-log placement — newest at bottom

Tested both top-newest and bottom-newest mockups. Bottom-newest
matches paper-score-sheet convention (read top-to-bottom in
temporal order) and lets the panel autoscroll to the most recent
entry naturally. Sprint 9 polish can add an explicit autoscroll
hook; for Sprint 8 the panel scrolls via standard CSS overflow.

### 13. Pip-count formula

The pip count for a side is the sum over each own-point of
`count * distance_to_off`, plus 25 pips per checker on the bar.
Off-tray checkers contribute zero. Standard starting position is
167-167. Implemented in `src/rules/pipCount.ts`; unit tests cover
the starting position, an empty board, bar checkers, and
opposing-checker isolation.

The bar contributes 25 (not 24) pips per checker by convention —
the standard backgammon scoring assumes a hypothetical full
traversal back to the starting edge plus the bear-off pip. The
unit test pins this with `pipCountFor(barOnly, side) === 25`.

## Consequences

- New pure modules: `src/rules/pipCount.ts`, `src/rules/notation.ts`
  (populated), `src/state/settings.ts`, `src/state/stats.ts`. All at
  100% line coverage.
- New UI components: `src/ui/PipCount.tsx`, `src/ui/MoveLog.tsx`,
  `src/ui/SettingsPanel.tsx`, `src/ui/RulesHelp.tsx`,
  `src/ui/ShowMovesOverlay.tsx`, `src/ui/ResignDialog.tsx`.
- Updated UI: `src/App.tsx` (composition), `src/ui/Controls.tsx`
  (Show Moves / Resign / Settings / Help buttons),
  `src/ui/Board.tsx` (Show Moves overlay slot, previous-dice prop),
  `src/ui/DiceTray.tsx` (previous-dice rendering).
- Reducer: schema v5 -> v6, three new actions
  (`SetSetting`, `ResetStats`, `Resign`), turn-tracking and notation
  fields. Existing `MoveChecker` / `EndTurn` / `RollDice` / `NewGame`
  / `NewMatch` / `UndoMove` / `ResetTurn` extended.
- Persistence shape gate updated for the new fields.
- 110 new test cases across all four tiers (unit + integration +
  component + e2e). 463 unit/component/integration tests pass; 56
  e2e tests pass on both desktop-chrome and ipad-safari profiles.
- Coverage: 98.2% overall lines, 99.6% on `src/rules/`, 100% on
  `src/ai/`, 98.91% on `src/state/`, 96% on `src/dice/` (unchanged
  from prior sprints), 97.1% on `src/ui/`.
- Architectural invariants intact: pure modules stay pure (lint
  enforces); the AI cannot cheat (settings/stats never reach the
  strategy); pointer events only; localStorage schema-versioned.
