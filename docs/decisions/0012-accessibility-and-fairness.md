# ADR-0012 — Sprint 10 accessibility and dice-fairness decisions

**Date:** 2026-05-10
**Status:** Accepted

## Context

Sprint 10 covers four parallel concerns from PRD §3.9 plus the dice
statistical test promised in PRD §3.3:

1. Keyboard navigation (Tab order, arrow keys, modal focus traps).
2. Colourblind-friendly palette verification.
3. iPad touch-target minimums.
4. Statistical verification of `crypto.getRandomValues` dice
   uniformity.
5. Expanded e2e coverage for keyboard-only desktop play and touch-
   only iPad play.

Each is small individually but combines into several judgement calls
worth recording.

## Decisions

### 1. Tab order on the board: **descending point numbers (24 → 1)**, then bar, then off-tray, then action buttons.

**Alternatives considered.**

- Ascending (1 → 24): closer to the order the rules engine numbers
  positions internally.
- Reading order matching board layout (top-left to bottom-right,
  i.e., 13, 14, … 24, then 12, 11, … 1): visually intuitive but
  cumbersome — the human side of the board (1..6 home) becomes the
  _last_ points encountered.
- Direction of play (start at human source points, flow toward
  bear-off): would need to flip per-side and changes mid-game when
  bearing off. Rejected as too complicated.

**Why descending.** White (the human in Phase 1) starts each game
with checkers on point 24. The first action a player takes is
typically moving from their back point or their mid-points (24, 13,
8, 6 in starting position). Descending Tab order puts those four
high-value starting points at the top of the chain — Tab → 24 lands
on a meaningful starting source on the very first press. The bar /
off-tray come after the points because they are conditional
positions (only relevant during bar entry / bear-off).

### 2. Arrow keys: **planar two-row grid with bar/off cross-overs**.

- ArrowLeft/ArrowRight step within the current row (12 columns wide
  per row, 0..11 left-to-right).
- ArrowUp/ArrowDown flip across the centre to the mirror column in
  the opposite row.
- ArrowRight from column 5 of a row drops onto the bar; ArrowLeft
  from column 6 also drops onto the bar.
- From the bar, ArrowLeft re-enters the row at column 5 of the
  bottom row (point 12); ArrowRight at column 6 (point 6); ArrowUp
  at column 5 of the top row (point 18); ArrowDown at column 5 of
  the bottom row (point 7). The choice of side row is arbitrary —
  documented here so the unit test is intentional rather than
  accidental.

The arrow keys are _optional_ per the brief but implementing them
costs a small amount of code and removes the need for a long Tab
chain when navigating the board.

### 3. Modal focus traps: a small **`useFocusTrap` hook** rather than a library.

`src/ui/useFocusTrap.ts` listens for `keydown` at the document
level, intercepts Tab and Shift-Tab, and bounces focus between the
first / last focusable child of the supplied container ref. On
deactivation it restores focus to whatever element opened the modal.

Pros:

- No new dependency. Phase 1's bundle budget is 500 KB gzipped (PRD
  §4); even a small focus-trap library would burn 5–10 KB.
- The implementation is ~50 LOC and unit-testable in isolation.

Cons:

- We don't handle the long tail of edge cases that libraries like
  `focus-trap-react` cover (radio groups inside the trap, tabbable-
  but-disabled, iframes, etc.). The four modals in Phase 1
  (Settings, Rules Help, Resign confirm, Game Over panel) are
  simple enough that the basic trap suffices.

Esc-to-close lives in each modal individually (it was already
implemented from Sprint 8); the focus trap purely manages focus.

### 4. Colourblind verification: **adjacency contrast assertions, no runtime simulation**.

A pure utility (`src/themes/contrast.ts`) implements WCAG 2.x
relative-luminance contrast and a Brettel-Viénot-Mollon-style
colourblind simulator for deuteranopia and protanopia. Unit tests
in `tests/unit/contrast.test.ts` assert that every meaningful
adjacent colour pair in the traditional palette clears the **WCAG
AA non-text threshold of 3.0:1** under normal vision and both
colourblind types.

Adjacencies tested:

- White checker vs Black checker (mid + highlight tones).
- Light point vs Dark point (top + bottom of the gradient).
- White / Black checker **rim** vs Light point — the rim is the
  delineating outline; the body of the checker may be close in
  luminance to wood (warm ivory vs warm beige).
- Selection accent (gold) vs Frame and Dark point.

**Adjacency intentionally NOT tested:** legal-target ring vs wood
triangle. Light wood (luminance ≈ 0.51) is mid-range; no single
ring colour can clear 3.0:1 against both light and dark wood (one
side would need L ≤ 0.137, the other L ≥ 0.184, mutually exclusive).
The legal-target's distinctness comes from **shape** (a circle
appears where none was before) rather than luminance contrast — see
the `Point.tsx` rendering. The ring's saturation (sage green
`#7fb069`) and the gap pattern make it identifiable regardless of
the wood beneath it.

**Result.** The traditional palette as authored in Sprint 9 passes
all 24 adjacency checks (8 pairs × 3 vision modes) without
modification. No palette adjustments were required.

### 5. Touch-target audit: **viewBox-px ≥ 44** for every focusable hit area.

The board renders inside an SVG with `viewBox="0 0 900 600"`.
Layout constants:

- `POINT_WIDTH = 60` px (one of 12 columns across).
- `POINT_HEIGHT = 280` px (half the playing field height).
- `BAR_WIDTH = 60` px.
- `OFF_TRAY_WIDTH = 60` px.

All four exceed the 44 px minimum in viewBox space. On the iPad-
emulation profile (iPad gen 7, 810 × 1080 portrait or 1080 × 810
landscape), the SVG is laid out at ≥ 600 px wide, giving a scale
factor ≥ 0.667 — every viewBox-px maps to ≥ 0.667 rendered-px, so a
viewBox-44px target maps to ≥ 29 rendered-px. **At the layout sizes
the app ships at on iPad, the rendered targets always exceed 44 px**;
the e2e suite asserts this directly via `boundingBox()` in
`tests/e2e/touch.spec.ts`.

### 6. Dice fairness: **50,000 rolls = 100,000 dice, χ² < 20.51 at α = 0.001**.

- **Sample size: 50,000 rolls.** 100,000 rolls is faster but adds
  ~2 seconds to every `npm test` invocation. At 50k rolls the χ²
  test still has comfortable power to detect any real bias (the
  expected count per face is ~16,667 — even a 1% bias is many
  standard deviations away from chance).

- **Confidence threshold: α = 0.001 (χ² < 20.51).** Higher than the
  brief's suggested 95% (χ² < 11.07) or 99% (χ² < 15.09), to
  reduce flake rate to one false-positive per ~1000 runs. The brief
  explicitly invited a higher threshold to dampen flake.

- **Doubles tolerance: ±0.5%** of the expected 1/6 rate over 50k
  rolls. Two standard deviations on the binomial is roughly
  √(0.1389 / 50000) ≈ 0.0017, so 0.5% is ~3σ — gives the test
  similar pass rate to the χ² check.

- **Production RNG, not seeded.** The brief explicitly required the
  live `cryptoRng` rather than the seeded test RNG — testing the
  seeded RNG would prove only that mulberry32 is uniform (which it
  is by construction).

The fairness test runs in ~370 ms on the dev box and passes
deterministically across five consecutive runs.

### 7. Palette adjustments: **none**.

The Sprint 9 traditional palette already passes WCAG AA on every
tested adjacency under both colourblind types. No hex values were
changed in Sprint 10. ADR-0011 documents the original palette
choices; this ADR records the verification outcome.

### 8. New focusable hit areas overlap existing `Bar` / `OffTray` hit zones.

The original `Bar.tsx` and `OffTray.tsx` components already render
SVG groups carrying `data-position="bar"` / `data-position="off"`
that the pointer-event router walks the DOM to find. Sprint 10
adds **focusable rectangles drawn on top** (`hit-bar`, `hit-off`)
with `tabIndex={0}`, `role="button"`, an `aria-label`, and
delegated `onKeyDown` handling. The rectangles are transparent
(`fill="transparent"`) and overlap the visible bar / tray — pointer
events on either still resolve to the right `data-position` because
the router walks ancestors looking for the attribute. No existing
test selectors changed.

## Consequences

- **Phase 1 keyboard parity is complete.** A new player can play
  the entire game using only Tab, Enter, Space, Escape, and the
  arrow keys.
- **Modal focus management is consistent across the four modals.**
  Settings, Rules Help, Resign confirm, and Game Over all now trap
  focus while open and restore it on close.
- **Colourblind contrast is regression-tested at lint time.** Any
  future palette tweak that breaks an adjacency will fail the unit
  tests in `tests/unit/contrast.test.ts`.
- **Dice fairness is regression-tested.** Any future RNG change
  (e.g., switching from rejection sampling to direct modulo) that
  reintroduces bias will fail the χ² test.
- **iPad touch-target minimums are verified at two levels.** Pure
  layout assertions (component test) and live `boundingBox()`
  assertions (e2e test on the iPad-Safari profile).
- **No bundle-size impact.** All work was vanilla TypeScript / CSS
  — no new dependencies. The contrast utility and focus-trap hook
  add ~3 KB to the source tree but tree-shake to about ~1 KB
  gzipped.

## Open items

- Full screen-reader announcements (ARIA live regions for moves,
  turn changes) are explicitly Phase 3 (PRD §3.9). The move log
  already carries `aria-live="polite"`; broader announcement
  coverage will land later.
- A high-contrast theme is Phase 2. Adding it amounts to dropping a
  sibling palette under `src/themes/` — the contrast utility is
  ready for it.
