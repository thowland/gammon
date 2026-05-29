# ADR-0024: Jacoby rule — N/A under the current match-only model

- **Date:** 2026-05-29
- **Status:** Accepted (Phase 2 close-out)
- **Phase:** 2 (Doubling cube) — explicit close of PRD §6 line item

## Context

PRD §3.10 lists Jacoby rule support for non-match (money) play as a
Phase 2 item:

> Jacoby rule applies in single-game (non-match) play.

ADR-0020 §7 deferred the implementation while we shipped the rest of
the doubling cube. Phase 2 close-out is the right time to make the
deferral explicit: either implement Jacoby, or document why we
aren't, so the PRD line item has a paper trail.

This ADR closes that loop. Jacoby is **N/A** under our current
data model; we choose not to ship it. If money-play mode is added
later, the implementation lands then.

## What Jacoby actually does

In money / non-match play (no target score), gammons and
backgammons normally pay 2× and 3× the cube. Jacoby modifies that:
**gammons and backgammons score as a normal 1-point win unless the
cube has been turned** (i.e., unless a double has been accepted at
least once during the game). The intent is to discourage "playing
on for the gammon" when neither player has a use for the cube —
without Jacoby, the leader could refuse to double a hopeless
opponent and run up extra equity by holding out for a gammon,
which slows money games dramatically.

The rule only meaningfully changes the outcome when:

1. The game ends in a gammon or backgammon, AND
2. The cube has not been turned, AND
3. There is no match target capping the win at 1 point already.

If any of those three conditions fail, Jacoby is silent.

## Why it's N/A in our model

The reducer's match state has no "no target" mode. Every game is
played inside a `MatchState` with `target >= 1` (see
`src/rules/match.ts` and `state/settings.ts`'s `SetMatchTarget`).
The smallest legal target is 1.

Walk the cases:

- **target ≥ 2.** Gammons / backgammons matter; the cube has not
  necessarily been turned. This is match play, where Jacoby
  **does not apply** (the rule is defined for non-match play
  only). Our behaviour is already correct.
- **target = 1.** Any win — normal, gammon, backgammon — ends the
  match (`applyGameResult` writes ≥ 1 to the winner's score; the
  reducer's match-over detection trips). The match-over winner is
  named correctly regardless of the multiplier on game points.
  Whether the multiplier was 1 (Jacoby) or 2/3 (gammon /
  backgammon) is **unobservable** at match-end — both produce the
  same match winner and the same `gameResult.winner` displayed by
  the GameOverPanel. The score literal in the match state differs
  (1 vs 2 vs 3) but the user never sees a match score above the
  target, and "won the 1-point match" is the only observable
  outcome.

So in every supported configuration, Jacoby either doesn't apply
(target ≥ 2) or its effect is unobservable (target = 1). Adding
the rule would mean:

- Adding a `jacobyEnabled` setting nobody can demonstrate the
  effect of, OR
- Auto-enabling it at target=1, which would just hide the actual
  game points (gammon worth 2) under a 1 — a less informative
  game-over panel for the same eventual outcome.

Neither option earns its complexity.

## Decision

Do not implement Jacoby. Document this ADR as the resolution of
the PRD §3.10 / §6 line item.

If "money play" is added later (no match target, score accumulates
indefinitely until a session-end), Jacoby becomes meaningful and
would land alongside that mode. The implementation footprint is
small:

- One field on `MatchState`: `cubeTurned: boolean` (set true on
  the first `AcceptDouble`).
- Branch in `applyGameResult`: when in money-play mode AND
  `!cubeTurned` AND `result.type !== 'normal'`, treat as normal
  (`points: 1`).
- Settings toggle.

No work is required to make today's code ready for that
extension — `MatchState` is already a non-trivial object and adding
a field is unconstrained.

## Consequences

- PRD §3.10 / §6 line item closed as N/A.
- No code or test changes.
- Phase 2 closeable.
- A future money-play mode would resurrect this requirement; the
  paper trail above is enough to know what to build.

## Alternatives considered

- **Implement Jacoby as a no-op setting** (toggle exists, has no
  observable effect at target=1). Rejected — settings should
  affect something the user can see.
- **Auto-apply at target=1.** Rejected — the game-over panel
  would report 1 point for a gammon, hiding from the user that
  the game actually was a gammon (they care about that even when
  the match ends regardless).
- **Add money-play mode now.** Rejected — out of Phase 2 scope
  and would require its own UX (no match indicator, infinite
  game count, session-end handling). Better as a Phase 3
  decision if anyone asks for it.
