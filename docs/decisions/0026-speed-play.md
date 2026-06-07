# ADR-0026 — Speed-play tap input mode

- Status: Accepted
- Date: 2026-06-07

## Context

User feedback: the classic "tap source, then tap destination" flow is
slow once a player knows the board well, especially on touchscreens
where every move requires two taps plus visual confirmation of the
in-between selection state. The doubles case (4 dice to spend per turn)
is the worst — 8 taps for a turn that the player has already planned.

Drag-and-drop is faster but requires more fine motor control on a
phone-sized screen and isn't keyboard-accessible.

We wanted a third input mode that is:

- One tap per die-use (50% fewer taps).
- Compatible with the existing pointer-events pipeline (CLAUDE.md
  invariant 4 — no HTML5 DnD).
- Indifferent to checker selection state (no intermediate "selected"
  display flicker on every tap).
- Reversible — players will tap the wrong column.

## Decision

Add a new `Settings.speedPlayEnabled` boolean (default **`true`**) that
turns on a tap-to-commit input mode. While speed-play is enabled, a
tap on a position that the human owns commits a single-die move from
that position using the **left** (next-to-be-used) die. The player
can:

- **Tap the dice** to swap which die is "next" — visually, the dice
  swap places and the highlight ring follows the new left die.
- **Tap dice** when no legal play remains to end the turn (existing
  behavior, takes precedence over flip).
- **Tap dice** when no current dice are rolled to roll (existing
  behavior, takes precedence over flip).
- **Drag** a checker from a source to a specific destination — useful
  when both dice should land on a single checker. Drag overrides the
  speed-play commit at `pointerup` time.
- **Undo** a tap via the hamburger menu's "Undo last die" item
  (existing item, unchanged — speed-play tap pushes the same
  turn-history snapshots that `MoveChecker` does).

### Resolved questions

| Question                                                              | Resolution                                                                                                          |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| If the left die can't make a legal move from the tapped source, then? | **Auto-fall-back to the right die.** No-op if neither die yields a legal destination from that source.              |
| How does bear-off work?                                               | **Tap the source point.** No separate off-tray target. `legalDestinationsFrom` already returns `'off'` where legal. |
| What does "undo" scope to?                                            | **Step-by-step (one die at a time).** Reuses the existing `UndoMove` reducer action and hamburger menu item.        |
| When both dice are used, does the turn auto-commit?                   | **No — require an explicit Roll/dice tap to commit.** Preserves the ability to undo right up until the player ends. |
| Does drag-and-drop still work?                                        | **Yes.** Drag overrides the speed-play commit at pointerup if the pointer travelled past the drag threshold.        |

### Reducer surface

Two new actions on `GameAction`:

- `SpeedPlayTap { position }` — try left die first, fall back to right
  die, dispatch `reduceMove(state, position, destination)` when a legal
  destination is found. No-op otherwise. Clears any pre-existing
  selection (drag-induced) so the shared `MoveChecker` machinery
  doesn't trip its "selection set but move illegal" branch.
- `FlipDice` — swap `diceRemaining[0]` and `diceRemaining[1]`. No-op
  on doubles, single-die remaining, or pre-roll states. **Does not**
  push a turn-history snapshot — a flip is reversible by another flip,
  and any subsequent `SpeedPlayTap` will create its own snapshot that
  captures the post-flip dice order so `UndoMove` reaches the correct
  pre-tap state.

### UI wiring

- `Board.tsx`: when speed-play is on and dice are rolled, a tap (with
  no preceding drag) dispatches `SpeedPlayTap` at `pointerup` instead
  of `SelectSource` at `pointerdown`. This way drag still works (the
  pointerup-only commit point waits to see if the gesture moved past
  the drag threshold). Keyboard `Enter`/`Space` on a focused position
  dispatches `SpeedPlayTap` in the same situation.
- `DiceTray.tsx`: gains optional `nextDice` and `highlightNext` props.
  When supplied, renders the dice in `nextDice` order (so flipping
  visually swaps them) and dims consumed dice. Highlights the next die
  with a thin selection-coloured ring.
- A new `'flip'` value joins `DiceAction` and is exposed by
  `DiceClickArea` when speed-play is on, two dice remain, and the two
  next-dice differ. `'end-turn'` and `'roll'` take precedence.

### Schema bump

`Settings.speedPlayEnabled` is a new field; `isSettings` rejects saves
that lack it, and `SCHEMA_VERSION` bumps from `7` to `8` so any
pre-existing save is discarded on load (consistent with prior settings
additions — ADR-0020 did the same on `cubeEnabled`).

## Consequences

- Players new to backgammon get a one-tap experience by default — the
  faster mode is the discoverable mode.
- Power users can switch back to click-and-click via the settings
  panel; nothing about the classic flow changed.
- The auto-fall-back simplifies the common "rolled a small and a
  large; tapped a far-from-home checker; the small can't land" case —
  the right die gets used silently. The trade-off is that a player
  who really wants the left die used in a non-obvious bear-off needs
  to flip first; the highlight ring on the left die surfaces the
  current choice so the surprise is small.
- The `DiceTray` rendering takes a tiny complexity hit (two new props,
  one optional ring), justified by the explicit "what's next" cue.
- Drag-and-drop coexists cleanly because the commit point moved from
  `pointerdown` to `pointerup`; the same machinery the drag path uses
  to wait for `pointerup` now also gates speed-play commits.

## Alternatives considered

- **Smart fall-back: try left → right → combined.** Rejected: too
  surprising. The user said "tap a column and use the left die"; an
  automatic combined-die move at the tapped destination is a stretch
  on the literal contract.
- **Two-step bear-off (tap source then off-tray).** Rejected: adds a
  tap (we're trying to remove taps) and a new hit target. The rules
  engine already disambiguates bear-off cleanly.
- **Auto-commit when both dice are used.** Rejected: removes the
  player's ability to undo right up to the moment they explicitly
  end the turn. The user picked the conservative option.

## References

- PRD §6 — speed-play deferred until Phase 3.
- ADR-0020 — cube toggle is the structural precedent for an opt-in
  gameplay setting.
- `src/state/game.ts` — `SpeedPlayTap` / `FlipDice` cases.
- `src/ui/Board.tsx` — pointer pipeline rewiring.
- `src/ui/DiceTray.tsx` — `nextDice` + highlight props.
- `tests/unit/speedPlay.test.ts` — reducer-level coverage.
- `tests/component/Board.test.tsx` — pointer / keyboard wiring.
