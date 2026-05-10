# ADR-0015 — Checker slide animation: lifted-overlay architecture, slot-diff identity, slide bumped 600 → 400 ms

- **Date:** 2026-05-09
- **Status:** Accepted

## Context

ADR-0011 shipped Sprint 9's animation surface: `<g class="gammon-checker">`
groups carry a CSS `transition: transform var(--gammon-anim-checker-slide)
ease-out` rule. ADR-0013 bumped the slide duration first 150 → 350 ms,
then ADR-0011's follow-up bumped it again 350 → 600 ms after playtesting
feedback that AI moves were hard to track.

Across all of those, the animation **never actually ran**. Checkers
visually teleported between points instead of sliding.

The root cause was structural: each `<Checker>` was rendered as a child
of its containing `<Point>` / `<Bar>` / `<OffTray>`. When a `MoveChecker`
dispatch flipped a checker's position from "owner of point 24" to "owner
of point 23", React unmounted the old `<g>` (under `<Point index={24}>`)
and mounted a new `<g>` (under `<Point index={23}>`). The CSS
`transition: transform` rule needs a **continuous DOM element** whose
`transform` attribute mutates from value A to value B; an unmount /
remount destroys that continuity, so the browser had nothing to
interpolate and the new `<g>` painted directly at the destination.

The previous architecture's bug-comment in `Checker.tsx` documented this
explicitly: "Currently the move-rendering path swaps DOM nodes per
render rather than animating individual pieces."

This ADR records the architectural fix and the duration retune that
followed once the slide actually ran.

## Decisions

### 1. Lift checker rendering into a single flat overlay group

`src/ui/CheckersLayer.tsx` is the home for every disc on the board. It
renders a single `<g data-testid="checkers-layer">` whose children are
30 `<g class="gammon-checker">` elements — one per physical checker —
each positioned via a `transform="translate(x, y)"` attribute computed
from a UI-side `Slots` map.

`Point.tsx`, `Bar.tsx`, and `OffTray.tsx` no longer render checker
discs. They render the chrome (triangles, rails, off-tray boxes,
selection borders, AI-preview rings, position number labels) but not
the discs themselves. The over-cap stack count label moved into a new
`StackCountLabels.tsx` overlay also at the SVG root, painted after the
checker layer so the count reads on top of the visible 5-th disc — the
same position the pre-refactor `<Point>`'s in-line label used.

Geometry is unchanged. A new `slotCoordinates(position, stackIndex,
side)` helper in `src/ui/layout.ts` re-uses the existing
`pointGeometry` / `checkerStackY` / `barCenter` / `barStackY` /
`offTrayGeometry` / `offStackY` helpers so the visible position of every
disc is pixel-identical to the pre-refactor render.

### 2. Slot identity scheme — stable per-side ids

Each side has 15 stable identities, named `${side}-${i}` for `i` in
`[0, 14]`. The same identity tracks the same physical disc through its
entire game lifetime. Identities are never recycled — a checker borne
off keeps its identity (it sits in the off-tray slot for the rest of
the game).

The `Slots` map is owned by `Board.tsx` via a `useRef<Slots | null>`
plus a parallel `useRef` of the previously-seen `state.board`. On each
render the board ref is compared to the current `state.board` by
identity; if they differ, `updateSlots(prev, nextBoard)` produces the
new slot positions. The hook lives in `src/ui/checkerSlots.ts`.

### 3. Slot-diff algorithm

Between renders, exactly one `MoveChecker` has been dispatched, which
produces:

- **Plain move.** One position lost a checker on the moving side; one
  position gained a checker on the same side.
- **Hit.** Same as above, plus the destination point lost the opposing
  checker (which now appears on the bar).

The diff runs per side. For each side, it tallies `(position, count)`
between the slots' implied board and the new board. The expected
delta is one (loser, gainer) pair per side; if either side has more
than one (e.g., a `NewGame` reset) the helper falls back to
`buildInitialSlots` on the new board — re-derive from scratch.

When a single (loser, gainer) pair exists, the algorithm:

1. Finds the highest-`stackIndex` slot at `(side, loser)` (the top of
   the source stack — the disc the user/AI lifted off).
2. Updates that slot to `position = gainer`, `stackIndex` = current
   count at `(side, gainer)`.
3. Leaves all other slots untouched. React's reconciler sees the same
   key/identity and reuses the same DOM element; the only change is
   the `transform` attribute, which the CSS rule interpolates.

### 4. Initial render avoids animating

On first mount (and on any "reset to fresh state" path —
`NewGame` / `NewMatch` / hydration from `localStorage`), the slots are
rebuilt from scratch via `buildInitialSlots(state.board)`. The first
render mounts every slot's `<g>` with its `transform` already at the
final coordinates — there is no previous transform value to interpolate
from, so CSS produces no animation.

This is the cleaner of the two options. The alternative — applying a
one-frame `transition: none` override on the first render — works but
adds a class-toggle dance and a one-frame layout-thrash window. Letting
the absence of a previous-transform handle it for free is simpler.

The same property catches `NewGame`: `updateSlots` detects the multi-
delta change from "current state" to "starting layout" and falls back
to `buildInitialSlots`. The new slots get fresh `<g>` mounts at their
starting coordinates; no transition fires.

### 5. >5-stack visible cap implemented as `opacity: 0`

The pre-refactor `<Point>` rendered at most 5 checkers and a count
label for stacks > 5. With slot identity the same logic is implemented
on the slot side: a slot with `stackIndex >= 5` renders with
`opacity={0}` rather than being unmounted.

We must NOT unmount over-cap slots. Unmounting and re-mounting on a
later render (when the count shrinks back below 6 and the previously-
hidden slot needs to re-appear) re-introduces the original teleport
bug: the new `<g>` mounts at the destination coordinates with no
prior transform, so the move that would have brought it down would be
the one that teleports.

Keeping the slot in the DOM at the column's logical position
(opacity 0, otherwise identical) means the slot is always the SAME
element across the over/under threshold. When the count drops back
below 6, the opacity flips from 0 to 1 — the slot was already at the
right position; it just becomes visible.

### 6. Slide duration: 600 → 400 ms

ADR-0011 set this 150 ms; ADR-0013 / ADR-0011-followup pushed it
350 → 600. Across all of those, the bug above meant the CSS
transition never ran — so the duration was effectively unused, and
each bump was a guess at "what would feel right if it ran."

With the slide actually running, 600 ms drags. 400 ms reads cleanly
without the eye losing track. We picked the mid-range of the user's
"250–500 ms" guidance and bumped the constant in
`src/themes/traditional.ts` and the CSS variable
`--gammon-anim-checker-slide` in `src/styles.css` to 400 ms.

The CSS easing stays at `ease-out`. The user's brief invited a swap
to `cubic-bezier(0.25, 0.46, 0.45, 0.94)`; the difference is small
enough at 400 ms that we left the simpler `ease-out` in place.

### 7. AI per-move cycle math is unchanged

ADR-0013's FLASH/SLIDE/HOLD ratios stay anchored at the 700 ms
reference (150 / 350 / 200) and scale linearly to whatever total the
caller passes via `aiMoveDelayMs`. The default total is still 1200 ms
(approximately FLASH 257 / SLIDE 600 / HOLD 343).

With CSS slide now firing for 400 ms, it finishes well within the
SLIDE phase — the destination preview cue still lands on a settled
checker (the slide ends at ~657 ms into the 1200 ms cycle; the
destination cue fires at 857 ms). Two hundred ms of breathing room
between "checker arrives" and "destination ring lights up" feels
fine; no further retune needed.

### 8. Hit-to-bar timing preserved

`--gammon-anim-hit-to-bar` stays at 250 ms. Per ADR-0013 §2, hit
travel co-occurs with the hitting checker's slide; a longer hit would
overshoot the visual settle. With the new architecture, hit-to-bar is
applied via the `data-hit-to-bar="true"` attribute on the slot's
`<g>` (the `CheckersLayer` accepts an optional `hitToBarMarker` set,
unused on this initial implementation but plumbed for future use).
The CSS rule `.gammon-checker[data-hit-to-bar='true']` continues to
apply.

### 9. Both human and AI moves animate (for free)

Because the animation is driven purely by `transform` change → CSS
transition, and slot-diff is an external observer of `state.board`,
both the human dispatch path (pointer / keyboard → `MoveChecker`) and
the AI driver (timer → `MoveChecker`) animate identically. No
separate code path is needed. Component tests cover both paths
(`tests/component/Board.test.tsx`, `tests/component/CheckersLayer.test.tsx`,
`tests/component/Keyboard.test.tsx`).

## Architectural-invariant tension and resolution

- **Pure modules untouched.** `src/rules/`, `src/ai/`, `src/dice/`,
  `src/state/` are not edited. Slot identity is a UI-only concern.
- **Schema unchanged at v6.** Slot identities are not persisted; on
  load the slots are rebuilt from scratch via `buildInitialSlots`. No
  `loadGame` discard for existing saves.
- **The AI cannot cheat.** Slot-diff observes `state.board` only; it
  has no influence on the rules engine or the AI strategy. The AI
  dispatches `MoveChecker` exactly like a human; the slot map updates
  in response.
- **Pointer events.** Drag-and-drop unchanged — the ghost checker is
  still rendered via `<Checker>` (the original component) with
  cursor-tracking coordinates, separate from the slot-driven
  `CheckersLayer`. The drag e2e tests pass on both desktop-chrome and
  ipad-safari profiles.
- **No doubling cube.** N/A.

## Test surface

- New `tests/unit/checkerSlots.test.ts` — 12 tests covering
  `buildInitialSlots` (canonical order, slot id stability, empty
  board, stack indices), simple moves, bear-off, bar entry, hits, and
  the rebuild-fallback path.
- New `tests/component/CheckersLayer.test.tsx` — 7 tests covering: 30
  total slots in a single layer, stable per-side ids, slot identity
  preserved across a move (no teleport), hit animates both checkers,
  over-cap slots stay mounted with `opacity: 0`, count label visible
  for stacks > 5, initial render carries the `gammon-checker` class.
- New `tests/fixtures/checkers.ts` — a `checksAt(position, side)`
  helper that wraps the new attribute-selector query so test sites
  stay readable.
- Updated assertions in `tests/component/Board.test.tsx`,
  `tests/component/Highlights.test.tsx`,
  `tests/component/ControlsLifecycle.test.tsx`,
  `tests/component/Keyboard.test.tsx`,
  and the e2e specs (`board.spec.ts`, `match.spec.ts`,
  `keyboard.spec.ts`, `touch.spec.ts`, `ai.spec.ts`) to use the
  attribute selector
  `[data-checker-side="..."][data-position="..."]`. The position
  groups (`<Point>` / `<Bar>` / `<OffTray>`) still exist but no longer
  contain checker discs; they hold the chrome.

## Consequences

- The animation that was paid for in ADR-0011 / 0013 actually runs
  now. Checkers slide between adjacent points, across the bar, in
  bear-off, and on bar entry. Hits animate both pieces in motion in
  the same render cycle.
- Slide duration is 400 ms (down from the unused 600 ms) — a real
  trade-off between "trackable AI move" and "snappy human input"
  rather than a knob with no effect.
- Tests that previously asserted "checker at position X" via the
  position-group's `within(...)` had to switch to attribute-selector
  queries. The cost is a one-time test refactor; the benefit is the
  test now genuinely verifies the rendered checker is at that
  position regardless of where it lives in the SVG tree.
- The DOM has 30 always-mounted checker `<g>` groups (15 per side)
  even on an empty board late in a game. The over-cap opacity-hide
  pattern keeps stack visuals identical to before; the cost is 30
  near-empty `<g>` nodes the browser must lay out, which is
  negligible at SVG scale.
- `src/ui/Checker.tsx` survives — it's used by the drag-ghost
  rendering path, where slot identity isn't needed and the ghost is
  driven by pointer-event-set coordinates rather than CSS transitions.

## Alternatives considered

- **One-frame `transition: none` on first mount.** Works but adds a
  class-toggle dance and a frame of layout-thrash. Letting the
  absence of a previous transform suppress the animation is simpler.
- **`framer-motion`'s `<AnimatePresence>` / `layoutId`.** Would solve
  the problem at the cost of a ~50 KB dependency that ADR-0011
  explicitly rejected. Not worth it for ~50 lines of CSS plus a slot
  diff.
- **Animate by re-keying the position group rather than the checker.**
  Doesn't help — the checker `<g>` is still a child of a remounting
  parent; the parent's stable key doesn't propagate identity to its
  child mounts.
- **Per-render `key={checkerId}` on the existing `<Point>`-children
  checkers.** Would work if every position rendered all 30 slot ids
  every render, with most invisible — equivalent to the lifted
  architecture but with worse locality (each `<Point>` re-iterates
  over all 30 ids). The flat layer is the cleaner expression.

## Phase 2 hooks

- **High-contrast theme.** The slot layer uses `GRADIENT_IDS.checkerWhite`
  / `GRADIENT_IDS.checkerBlack` exactly like the pre-refactor
  `<Checker>` did. A high-contrast theme that swaps the gradients
  works without touching `CheckersLayer.tsx`.
- **Sound effects.** A `slideStart` / `slideEnd` audio cue could be
  triggered from the same `useEffect` that updates the slot ref —
  the diff reveals the moving slot id, the SLIDE phase length is
  known.
- **Doubling-cube graphic.** Lives outside the checker layer; no
  interaction with this ADR.
