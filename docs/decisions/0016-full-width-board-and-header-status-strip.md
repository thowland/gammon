# ADR-0016 — Full-width board, header status strip, modal move log

- **Date:** 2026-05-10
- **Status:** Accepted
- **Sprint:** Phase 2 fit-and-finish

## Context

The Sprint 11 layout (ADR-0014) put the board on the left and a side
column on the right carrying the turn indicator, scoreboard, pip count,
move log, and hamburger anchor. Player feedback during early Phase 2
playtesting was that the board felt small on widescreen displays
because of the right column, and that there was no concise place to
surface transient gameplay messages (illegal moves, dance forfeits,
unused dice).

## Decision

1. **Board spans the full window width.** The right column is removed.
   The stage now uses a two-row grid (`header` / `board`), with the
   board area filling the remaining vertical space. The SVG keeps its
   `viewBox="0 0 900 600"` so its 3:2 ratio is preserved while
   stretching to the available width.

2. **Header strip carries the around-the-board chrome.** Left to right:
   `PrimaryActions` (Roll/Done), `TurnIndicator`, `Scoreboard`,
   `PipCount`, an inline `StatusMessage` slot, and the `HamburgerMenu`
   trigger. The "Gammon" h1 heading is dropped — the page title (set
   in `index.html`) carries the brand without occupying screen real
   estate.

3. **Move log moves into a modal dialog.** A new "Move log" entry in
   the hamburger menu's META group opens `MoveLogDialog`, which wraps
   the existing `MoveLog` component unchanged. The
   `settings.moveLogVisible` toggle is preserved — when off, the inner
   `<MoveLog />` returns null even when the dialog is open.

4. **Header `StatusMessage` surfaces three transient events:**
   - **Illegal-move attempt** ("That move isn't legal.") — when a
     `MoveChecker` dispatch leaves `state.board` unchanged.
   - **Couldn't use a die** ("You couldn't use a die." /
     "Computer couldn't use 2 dice.") — when a turn ends with
     `diceRemaining` non-empty and it wasn't a dance.
   - **Dance** ("You danced — no legal moves with this roll." /
     "Computer danced …") — when `lastTurnDanced` flips to a side.

   Messages **persist until the next progressive action** (Roll, End
   turn, Undo, Reset turn, New game, New match, Resign). The strip is
   `role="status"` + `aria-live="polite"`.

## Implementation notes

- `GameContext` is now exported from `GameProvider.tsx`. `AppShell`
  re-provides it with a wrapped `dispatch` that:
  - tags every `MoveChecker` attempt with the pre-dispatch board so a
    follow-up effect can detect a no-op reducer return;
  - increments an `attemptTick` state on every `MoveChecker` so the
    effect re-runs even when the reducer returns the same state
    reference (the common path for illegal moves);
  - clears the prior status on any of the seven progressive actions.

- The AI driver inside `GameProvider` calls the inner `useReducer`
  dispatch directly (not the wrapped one), so AI activity does not
  spuriously clear the message. The detector still fires on AI-driven
  state transitions (dance / leftover dice).

- `pipCount` and the move-log toggle in `Settings` continue to
  function. Hidden pip count collapses the header strip naturally; the
  status slot still holds the right-side layout.

## Consequences

- The board is significantly larger on a 1440 × 900 desktop display
  (the previous side panel claimed ~340 px of width). On iPad
  (1180 × 820) the board is also taller because the header is a single
  short row instead of three stacked rows.
- The move log requires one extra click to view. This is acceptable
  given how rarely it's consulted mid-game (it's primarily for
  reviewing a finished game).
- Status messages give real feedback when players try moves that don't
  work, replacing the previous behaviour where invalid clicks were
  silently dropped.

## Rejected alternatives

- **Two-column layout with a thinner side panel.** Still costs ≥240 px
  of horizontal space on iPad and forces the move log to compete with
  status text for vertical space.
- **Toast notifications.** Float over the board, distract from
  gameplay, and require auto-dismiss timing tuning. The persistent
  inline strip stays out of the way and matches the existing
  scoreboard/pip-count visual rhythm.
- **Pip count in the move-log modal.** Hides a frequently-glanced
  number behind a click. Keeping it inline in the header preserves
  at-a-glance access.
