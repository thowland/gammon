# ADR-0008: Match play, schema v4 → v5, NewGame vs NewMatch, SetMatchTarget timing

- **Date:** 2026-05-09
- **Status:** Accepted
- **Sprint:** 7 (Match play and scoring)

## Context

Sprint 7 introduces match-to-N play on top of the single-game flow
already in place after Sprint 6. The brief specified the broad shape
(`rules/match.ts` pure module; reducer folds `GameResult` into match
state on every game-finishing move; smarter `NewGame`; new `NewMatch`
and `SetMatchTarget` actions; schema bump v4 → v5; UI scoreboard and
extended game-over panel) but left several non-trivial calls to be
made. This ADR records them.

## Decisions

### 1. Cube placeholder lives in `rules/match.ts` from the start

`MatchState` carries a `cubeValue: 1` (literal type) field even
though Phase 1 has no doubling cube (CLAUDE.md invariant 7). Two
reasons:

- Persistence schema. If we add the cube field in Phase 2 we'd bump
  the schema again and discard saves. Adding the placeholder now
  costs nothing (the field is always `1`) and means Phase 2's schema
  bump only fires when the on-disk shape _actually_ changes (e.g.,
  when we add cube ownership / Crawford flag).
- Award formula. `applyGameResult` already multiplies
  `result.points * match.cubeValue`. With `cubeValue = 1` this is a
  no-op, but it means Phase 2 doesn't have to alter the formula
  (just allow `cubeValue` to widen).

The literal type `1` (rather than `number`) is a typed reminder that
Phase 1 must not start using cube values 2/4/8/...; any patch that
tries will fail typecheck.

We **did not** add cube-on/off settings, double / take / drop
actions, or Crawford rule logic. Those are explicitly Phase 2 per
PRD §3.10 and CLAUDE.md.

### 2. `applyGameResult` does not clamp overshoot

A gammon (2 points) when the winner needs only 1 point pushes the
score past `target`. Two options were considered:

- **Clamp** the awarded points to `max(0, target - currentScore)`,
  so the score never exceeds the target.
- **Don't clamp.** The score reflects the actual award; the match is
  over because `score >= target`.

We chose **don't clamp** because:

- It matches how human players keep score on paper. A 2-point gammon
  in a 1-point match is recorded as 2-0 ending the match, not 1-0.
- `isMatchOver`'s `>= target` check handles overshoot trivially.
- Stats tracking (Sprint 8) will want to record the actual
  per-game points, and clamping at the match level would force the
  stats layer to undo the clamp.
- Any future cube logic (Phase 2) will involve much larger overshoot
  scenarios; building the API around clamping now would be wrong.

### 3. `applyGameResult` is not idempotent on a finished match

If a caller dispatches `applyGameResult` twice for the same finished
game (or applies a second game result after the match is over), the
score keeps growing. The pure function does not check
`isMatchOver(match)` before applying.

The reducer is responsible for not finishing another game once the
match is over — it does so by stamping `gameResult` and refusing
`MoveChecker` until `NewGame` clears it. The pure module stays simple
and side-effect-free.

### 4. NewGame vs NewMatch — keep both, give NewGame the smarts

Three options for the inter-game flow:

- **A.** `NewGame` always resets the score; force the user to use
  some other mechanism (e.g., a dedicated "Continue match" action)
  to play the next game in a match.
- **B.** Replace `NewGame` with two actions: `ContinueMatch` and
  `NewMatch`.
- **C.** `NewGame` is smart: if the match is in progress, preserve
  the score and reset the board (== "continue the match"); if the
  match is over, start a fresh match (== "new match"). Also expose
  `NewMatch` as an explicit reset.

We chose **C**. Rationale:

- The single button labelled "New Game" / "Continue" / "New Match"
  in the UI is cleaner than two buttons. Sprint 6 already shipped a
  global "New Game" button in `Controls.tsx`; flipping its
  _semantics_ (not its testid) per match state is a cheap UX win.
- Keeping `NewMatch` as a separate, always-resets action covers the
  "I want to start a fresh match mid-flight" case (e.g., the future
  settings panel's "Reset match" option).
- Both actions share most of their reducer body
  (`{...initialGameState(), humanSide, aiDifficulty, match: ...}`),
  so the duplication is two lines.

**Outcome:** `NewGame` and `NewMatch` are both kept. `NewGame` is
the everyday button; `NewMatch` exists for explicit resets. This
matches the brief's offer to "keep one or both — your call".

### 5. `SetMatchTarget` is rejected once the match has started

The brief said "Mid-game changes to match target should be ignored
or rejected — `SetMatchTarget` is only valid when
`match.score.white === 0 && match.score.black === 0`".

We chose to **silently no-op** (return the same state) rather than
throw. The reducer has no error channel, and any throw would crash
the React render path. The `Controls.tsx` UI mirrors the rule by
disabling the `<select>` when the match score is non-zero, so the
user can't _try_ to dispatch the action mid-match in normal use.
Tests cover both the reducer no-op and the UI-disabled paths.

A follow-up consideration: should `SetMatchTarget` ALSO be rejected
when a game is in progress (e.g., dice rolled but not committed)
before the match score is non-zero? We chose **no** — before the
first game finishes, the running score is still 0-0 regardless of
the in-flight game state, and changing the target there is harmless.
The simpler "score is 0-0" predicate is sufficient.

### 6. `SetMatchTarget` floors and clamps invalid input

The reducer rejects (no-op):

- non-finite `target` (`NaN`, `±Infinity`)
- `target < 1`

It floors a non-integer (`5.7 -> 5`) so a UI bug passing a stringly-
typed numeric doesn't produce a fractional target. The pure
`newMatch` helper applies the same clamp/floor independently, so
both paths agree on what's valid.

### 7. Game-finishing move atomically updates `match`

When `MoveChecker` triggers `checkGameOver`, the reducer folds the
result into `match` in the same state transition rather than
emitting a follow-up `ApplyGameResult` action. Two reasons:

- **Atomicity.** There is never a tick where `gameResult !== null`
  but `match.score` is stale. The persistence layer (`saveGame`
  effect) sees a single consistent state.
- **No follow-up action means no race.** If we emitted
  `ApplyGameResult` after `MoveChecker`, we'd need to make sure
  nothing intervenes between them — adds complexity for no benefit.

### 8. Schema bump v4 → v5 — additions

Added one field on `GameState`:

- `match: MatchState` — `{ target: number, score: { white, black },
cubeValue: 1 }`.

`isPlainGameStateShape` (`persistence.ts`) extended to require:

- `match` is an object with finite `target >= 1`,
- `cubeValue === 1` (Phase 1 invariant),
- `score.white` and `score.black` are numbers.

Invalid blobs yield `null` from `loadGame`, the documented mismatch
behaviour. v4 saves are discarded.

We did not introduce a v4 → v5 migration. The plan's persistence
strategy (CLAUDE.md invariant 6) is "discard on schema mismatch and
start fresh"; migrations are not in scope.

### 9. Scoreboard is its own component, always visible

`src/ui/Scoreboard.tsx` is a small, dedicated component bound to the
match state. It's rendered above the board at all times — even
before any game has finished — so the player always knows what
target they're playing to. Sprint 8's polish pass will style it; for
Sprint 7 the markup is plain text with `data-testid` attributes for
tests.

We did not fold the scoreboard into `Controls.tsx`. Match score is
a different concern (positional information) from action buttons
(turn lifecycle), and Sprint 8's settings panel will absorb the
match-length selector — keeping the scoreboard separate now means
Sprint 8 doesn't have to refactor.

### 10. Match-length selector lives in `Controls.tsx` for Sprint 7

The brief explicitly said "minimal; Sprint 8 has a real settings
panel". We added a `<select>` with options 1, 3, 5, 7, 9, 11 in the
existing Controls bar. Disabled when the match is in progress.
Sprint 8 will move it into the proper settings panel and likely
extend the option list.

### 11. Tests match the brief's three tiers

- `tests/unit/match.test.ts` — pure-module tests (24 cases): newMatch
  shape, applyGameResult arithmetic, isMatchOver, matchWinner, gammon
  / backgammon math, target=1 overshoot.
- `tests/unit/game.test.ts` extended (16 new cases) — finished game
  updates `state.match.score`; `NewGame` preserves vs. resets;
  `NewMatch` always resets; `SetMatchTarget` accepted before any
  game finishes; rejected mid-match; floored/clamped on invalid
  input.
- `tests/component/Scoreboard.test.tsx` (3 cases) — scoreboard
  rendering.
- `tests/component/GameOverPanel.test.tsx` extended (7 new cases) —
  match-continues vs match-over flavours, "New Match" CTA.
- `tests/component/Controls.test.tsx` extended (3 new cases) —
  match-length selector default, change, disabled-mid-match.
- `tests/e2e/match.spec.ts` (4 cases per profile) — 1-point match
  ending, scoreboard updating, selector disabled state.

## Consequences

- New module: `src/rules/match.ts` (pure, 100% line coverage).
- `src/state/game.ts` schema bumped to v5; new actions
  `SetMatchTarget`, `NewMatch`; `NewGame` semantics extended;
  `MoveChecker` folds GameResult into match.
- `src/state/persistence.ts` shape gate extended for `match`.
- `src/ui/Scoreboard.tsx` new.
- `src/ui/GameOverPanel.tsx` rewritten for two flavours.
- `src/ui/Controls.tsx` adds match-length selector.
- `src/App.tsx` mounts the scoreboard.
- 53 new test cases (24 match.test, 16 game.test extension, 3
  Scoreboard, 7 GameOverPanel extension, 3 Controls extension, 8
  e2e match.spec across two profiles).
- Coverage: 98.24% overall, 100% on `src/rules/match.ts`, 99.6% on
  `src/rules/`, 98.28% on `src/state/`, 100% on `src/ai/`.
