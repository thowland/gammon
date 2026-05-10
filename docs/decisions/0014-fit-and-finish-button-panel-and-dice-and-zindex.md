# ADR-0014 — Fit-and-finish: button panel refactor, dice colour-coding, legal-target z-index

**Date:** 2026-05-09
**Status:** Accepted

## Context

After Phase 1 stabilised, three usability issues surfaced:

1. **Roll and Done were indistinguishable** from the secondary buttons in the
   `Controls.tsx` flex-wrap row, even though they're used dozens of times per
   turn. "Whose turn is it" was buried mid-column behind the difficulty
   selector.
2. **Dice rendered identically regardless of who rolled them** and the empty
   `null` slot showed two ghost squares with a "–" character that confused
   players. A separate "previous dice" tray duplicated this information.
3. **The green legal-target ring on a `<Point>`** was painted as a child of
   the point's group; tall checker stacks (e.g., the starting position's
   point 6 with 5 checkers) sat on top of the ring in SVG document order,
   visually occluding it.

The UXD spec at `docs/design/button-panel-refactor.md` covers (1) in full
detail (633 lines, ASCII wireframes, sizing tables, state rules). This ADR
records the implementation, the resolution of the spec's five open
questions, and the smaller per-issue decisions for (2) and (3).

## Resolved open questions from the UXD spec

The spec ended with five open questions for the user. The user's answers
are:

1. **Stats item** → deep-link into the existing Settings modal. Implemented
   via a new `defaultSection?: 'game' | 'display' | 'stats'` prop on
   `SettingsPanel` and a small `useEffect` that scrolls
   `#settings-{section}` into view on mount.
2. **"AI thinking…" sub-indicator** → dropped. The on-board AI move-preview
   cue from ADR-0013 is the canonical "AI is moving" feedback. The
   `<span className="ai-thinking">` and its `data-testid="ai-turn-indicator"`
   are gone; tests that asserted on the placeholder are gone with them.
3. **"New match" semantics** → a single menu item labelled "New match". When
   clicked mid-match it shows a confirm dialog ("Start a new match? Current
   score will be reset.") before dispatching `NewMatch`. After match-over
   it dispatches `NewGame` directly (the smart "preserve match score
   mid-match, reset on match-over" reducer branch from Sprint 7) — no
   confirm because the match is already over.
4. **Group labels (TURN / GAME / MORE)** → removed. Three groups are now
   separated by thin dividers only. The menu is small enough not to need
   verbose labels.
5. **Hamburger anchor** → top-right of the right column (`.gammon-side-top`
   in the new grid).

## Change 1 — Dice colour and null-slot fix

### Decision

- When `state.dice === null` the dice tray renders **nothing** in its slot —
  no rect, no "–" placeholder. The wrapping `<g data-testid="dice-tray">`
  is still emitted so the SVG document order stays stable, but the slot is
  visually empty.
- Dice are **colour-coded by the side that rolled them**. The `DiceTray`
  component takes a new `side: Side` prop:
  - **white player** — ivory body with dark pips (the prior look).
  - **black player** — dark walnut body with cream pips.
- The previous "fading-secondary previous-dice" pair and its
  `data-testid="previous-dice"` are removed. Colour coding does the job
  the previous-dice pair used to do (telling the human at a glance whose
  roll is on the table). `state.previousDice` is left in the persisted
  schema so we don't need a schema bump (CLAUDE.md invariant 6); UI code
  no longer reads it.

### Tokens added

The traditional palette's `dice` token grew from one flat object into a
two-flavour group:

```ts
dice: {
  white: { start, end, pip, border },  // unchanged from pre-refactor
  black: { start, end, pip, border },  // new
}
```

The `black` flavour derives directly from the existing dark-checker family:

| Black-die token    | Source token in `traditionalColors`        | Reason                                                   |
| ------------------ | ------------------------------------------ | -------------------------------------------------------- |
| `start` `#5a3a22`  | `checker.black.highlight`                  | Lighter walnut tone — top of the gradient catches light. |
| `end` `#3a2210`    | `checker.black.mid`                        | Darker walnut tone — bottom of the gradient.             |
| `pip` `#f0d9b5`    | `checker.black.label` (= `point.lightTop`) | Cream pip for AAA contrast on the dark body.             |
| `border` `#0a0502` | `checker.black.rim`                        | Same outer rim as the dark checker.                      |

A second SVG gradient id `g-dice-dark` is registered alongside the existing
`g-dice` (kept for the white flavour) so consumers can reference either by
id. Both gradients are defined in `BoardDefs.tsx`.

### Test surface

- New `tests/component/DiceTray.test.tsx` covers the empty state, the
  side colour-coding, and the pip-colour flip.
- Old assertions on `data-testid="previous-dice"` and the "–" placeholder
  are removed.
- A new e2e check in `tests/e2e/sprint11.spec.ts` verifies the rolled
  dice carry `data-side="white"` and use the `g-dice` gradient.

## Change 2 — Legal-target ring z-index

### Decision

The ring was previously rendered inside `Point.tsx` as a sibling of the
checker stack, before it in document order. SVG paint order is document
order, so a 5-tall stack at point 6 painted over the ring.

Solution: render the ring in a top-level overlay group **after** the
points (and after Bar, DiceTray) in `Board.tsx`. The new pattern:

```tsx
{
  state.selection !== null && legalTargets.size > 0 ? (
    <g data-testid="legal-targets-overlay" pointerEvents="none">
      {Array.from(legalTargets).map((pos) =>
        typeof pos === 'number' ? (
          <LegalTargetRing key={`lt-${pos}`} index={pos as PointIndex} />
        ) : null
      )}
    </g>
  ) : null;
}
```

The geometry of `LegalTargetRing` mirrors the original ring exactly
(`pointGeometry(index)`, `r = CHECKER_RADIUS / 2`, sage-green with 0.55
opacity), so the visible position is unchanged from before — only the
layering moved.

### Why `pointer-events="none"` is the right answer

The ring is purely decorative; the actual hit-testing lives on the
`PointHitArea` rect already painted under the point's group. With
`pointer-events="none"` on the overlay, clicks fall straight through to
the underlying hit area. The legal-target rendering and the click
acceptance are now independent layers — exactly what we want.

### Test surface

- `tests/component/Highlights.test.tsx` gains a new test: select a piece
  whose roll makes point 6 a legal destination, assert the overlay group
  exists and the ring is a child of it.
- `tests/e2e/sprint11.spec.ts` adds a smoke check: tap point 8 with dice
  (2, 5), verify `legal-target-6` carries `data-legal-target-overlay="true"`.

## Change 3 — Button panel and right-column refactor

Implements the UXD spec verbatim, with the five resolved questions above
applied. Components added:

- `src/ui/PrimaryActions.tsx` — the Roll and Done strip (120×56 desktop /
  112×48 iPad). Hidden on the AI turn; Roll hides once dice are rolled,
  Done shows in the same slot.
- `src/ui/HamburgerMenu.tsx` — 44×44 trigger top-right of the right
  column, with a wood-veneer dropdown panel that traps focus via
  `useFocusTrap` while open. Items: Undo, Reset turn, Show Moves (toggle
  — keeps menu open), Resign, New match (mid-match confirm dialog),
  Settings, Rules help, Stats. Three groups separated by thin dividers,
  no group labels.
- `src/ui/TurnIndicator.tsx` — "Your turn" / "Computer's turn" /
  "Game over" with a subtle background tint per side (uses existing
  `accent.turnGlowHuman`, `accent.turnGlowAi`, `accent.selection` tokens
  at 0.12–0.15 alpha).

`src/App.tsx` was rewired to compose the new sections:

```
.gammon-stage-inner = grid (3 rows × 2 cols)
  row 1: heading        | heading
  row 2: PrimaryActions | HamburgerMenu trigger
  row 3: Board          | TurnIndicator + Scoreboard + PipCount + MoveLog
```

`Controls.tsx` is no longer mounted by `App.tsx`. It survives as a
**test-helper component** that bundles every legacy `data-testid` so
component-level tests (`Board.test.tsx`, `ControlsLifecycle.test.tsx`,
`Highlights.test.tsx`, `AIPreview.test.tsx`) continue to find the
expected buttons without per-test rewrites. New tests should target
`PrimaryActions`, `HamburgerMenu`, and `TurnIndicator` directly.

`MoveLog.tsx` lost its collapse toggle (the Settings checkbox still
hides it) and gained:

- a `tabindex="0"` `<ol>` so keyboard users can scroll history with
  arrow / PageUp / PageDown / Home / End;
- an auto-scroll-to-bottom effect keyed on `state.moveLog.length`,
  switching to `behavior: 'auto'` when `prefers-reduced-motion: reduce`.

`SettingsPanel.tsx` gained an optional `defaultSection?` prop and three
`<section id="settings-{game|display|stats}">` anchors for the deep-link.

## Architectural-invariant tension and resolution

- **Pure modules untouched.** `src/rules/`, `src/ai/`, `src/dice/`,
  `src/state/` were not edited. The schema is unchanged at v6.
- **Schema kept at v6 even though `previousDice` is no longer read.**
  Bumping the schema would discard every player's saved game on first
  load after this update, for no functional benefit. CLAUDE.md
  invariant 6 ("Persistence is `localStorage`, schema-versioned") is
  honoured by keeping the field present in the persisted shape; it's
  simply unused by the UI now. The minor cost (a dead field on disk) is
  the lesser evil compared to forcing every player to lose their match
  state.
- **Modal focus-trap behaviour preserved.** `useFocusTrap` is reused
  unchanged for the Settings, Rules Help, Resign, Game Over, AND new
  Hamburger menu surfaces.
- **`prefers-reduced-motion` respected** in MoveLog auto-scroll and in
  every existing animation (no new keyframes were added).
- **Keyboard parity intact.** The `keyboard.spec.ts` suite still
  exercises a full keyboard-only run; tests that previously focused
  Settings or Help directly now first focus the hamburger trigger,
  press Enter to open, and then Tab into the menu.
- **Touch targets ≥ 44 × 44 px on iPad.** The existing
  `tests/component/TouchTargets.test.tsx` viewBox math still passes; a
  new e2e test in `touch.spec.ts` measures the rendered hamburger
  bounding box on the iPad-Safari profile.

## Consequences

- The right column reads top-to-bottom: turn indicator → match score →
  pip count → move log, exactly as the spec requires.
- The two primary actions are unmistakably primary (large, gold, in
  their own strip) and never compete with secondary controls for
  attention.
- Half the buttons in `Controls.tsx` no longer occupy permanent
  real estate — they live behind one tap.
- E2E tests that previously clicked a secondary button by `data-testid`
  now first open the menu. The cost is one extra click per test; the
  benefit is the user-facing UI matches the design spec.
- `Controls.tsx` survives as a test bundle. A future cleanup could
  remove it once every legacy component test has been re-pointed at
  the new components, but the cost-benefit isn't there for Phase 1.

## Alternatives considered

- **Schema-bump and remove `previousDice`.** Cleaner internally but
  forces a save discard on every existing player. Rejected for the
  reason given above.
- **Render the legal-target ring with `<svg> z-index` (SVG 2)**. SVG 2
  z-index is not implemented in any current browser engine; document
  order is the supported answer.
- **Keep the AI-thinking sub-text**. The on-board cue (ADR-0013) is
  already the canonical signal; a duplicate text indicator added
  visual flicker for no information gain.
- **Stats as its own modal.** Spec constraint was "no new modals." Deep-
  linking into Settings honours the constraint and gives the player a
  one-click route from the menu to where stats already live.
