# ADR-0011 — Sprint 9 visual polish: theme architecture, animations, fonts

- **Date:** 2026-05-09
- **Status:** Accepted
- **Sprint:** 9

## Context

Sprints 1–8 produced a fully functional game whose board nonetheless
looked like an MVP — flat fills, no gradients, no animations, system
sans throughout. PRD §3.8 calls for a traditional wood-grain theme
with smooth motion and a viewport-locked layout that works on
landscape iPad and ≥ 1280px desktop, with portrait letterboxing.

Sprint 9 had to deliver that pass without touching rules / AI / state
logic, without adding a runtime animation library, and without
breaking the existing test suite (463 tests at sprint start, growing
to 481 by end).

## Decisions

### 1. Theme architecture: data-only modules, SVG defs by id

The traditional palette ships as a pure data module
`src/themes/traditional.ts` exporting:

- a `ThemeColors` interface (the contract Phase 2's `high-contrast`
  must match);
- a populated `traditionalColors` constant;
- a stable `GRADIENT_IDS` map (`g-frame`, `g-point-light-down`, …)
  used as the contract between the SVG `<defs>` block in
  `BoardDefs.tsx` and the consuming components (`Point`, `Checker`,
  `Bar`, `OffTray`, `DiceTray`);
- a `FILTER_IDS` map for soft drop-shadow filters;
- `animationDurations` and `fonts` records.

`src/themes/index.ts` is the registry: a single `getThemeColors(theme)`
function maps a `Settings.theme` value to the palette. Phase 2 adds
high-contrast by writing a sibling `highContrast.ts` and adding one
`case` to that switch — settings-panel UI, `<defs>` block, and the
consuming components are unchanged.

**Alternatives considered.**

- _CSS variables for everything._ Rejected because gradient stop
  colours have to live somewhere — pushing them into CSS would split
  the palette across `.css` and `.ts`, doubling the maintenance
  surface. Keeping the source of truth in TypeScript and exposing only
  a few CSS animation timings as `--gammon-anim-*` keeps it tight.
- _Theme provider via React context._ Overkill for Phase 1 — only one
  theme exists. The current shape lets `useGameState()` consumers read
  `settings.theme` and import the matching palette synchronously.
  Phase 2 can layer a context provider on top without a rewrite.

### 2. Animation library: none

All Sprint 9 motion is SVG transforms + CSS transitions and keyframes:

| Animation         | Trigger                                    | Duration | Mechanism                                                     |
| ----------------- | ------------------------------------------ | -------- | ------------------------------------------------------------- |
| Checker slide     | `<g class="gammon-checker">` re-positioned | 150ms    | CSS `transition: transform`                                   |
| Hit-to-bar        | `data-hit-to-bar="true"` (hook reserved)   | 250ms    | CSS `transition: transform` (cubic-bezier)                    |
| Dice tumble       | Die value transitions null → value         | 400ms    | CSS `@keyframes gammon-dice-tumble` on `.gammon-die.tumbling` |
| Turn-handoff glow | `sideToMove` flip → `data-glow-side`       | 500ms    | CSS `@keyframes gammon-turn-glow` on `.gammon-turn-glow`      |

A `prefers-reduced-motion: reduce` media query disables all of them —
required by WCAG 2.1 and very cheap when the durations live in CSS.

**Alternatives considered.**

- _framer-motion._ Wonderful library but adds ~50KB gzipped to a
  bundle currently at 75KB. PRD §4 caps the SPA at < 500KB gz, but
  the spirit of the constraint is "fast load, no bloat". Pure CSS
  meets every Phase 1 animation requirement.
- _react-spring._ Same trade-off, similar size, no advantage over
  CSS for the current animation surface.
- _SVG SMIL._ Deprecated in Chrome years ago; unsafe.

### 3. Fonts: system stack, no web font

Chosen stack:

- Headings (serif): `"Iowan Old Style", "Palatino Linotype", "Book Antiqua", "Hoefler Text", Palatino, Georgia, serif`
- Body (sans): `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`

**Why no web font.** PRD §4 names "offline" as a non-functional
requirement: once loaded, the app must work without network. A Google
Font import would either FOUC at first paint or block first paint on
network. The system serif stack lands on Iowan Old Style on macOS /
iPadOS (a transitional serif close in feel to Crimson Text /
Garamond) and Palatino Linotype / Book Antiqua on Windows; both are
appropriate to a traditional backgammon look. Ship-day-zero
equivalence to a curated web font is not worth the network dependency.

**Alternatives considered.**

- _Crimson Text via `<link>` in `index.html`._ The intended look but
  introduces network dependency and a render-blocking request.
- _Bundling a webfont via Vite asset pipeline._ Would meet offline
  but adds ~50KB of font data — disproportionate for a single-player
  game whose typography is incidental.

If Phase 2 wants curated typography, the change is one CSS variable
flip plus the asset pipeline addition.

### 4. Layout: fixed-aspect stage, portrait letterbox

The viewport hosts a single `gammon-stage` whose inner box is
constrained to a 16:9 aspect ratio:

```css
width: min(100vw, calc(100vh * 16 / 9));
height: min(100vh, calc(100vw * 9 / 16));
```

Inside the stage, a 2-column grid (3fr / 1fr) places the board on the
left and the side panel (scoreboard, pip count, move log, controls)
on the right. Heading runs across both columns at the top.

When the viewport is portrait (e.g., iPad rotated, 810×1080), the
stage clamps to height-driven dimensions (height 100vh, width = 100vh
× 16/9 capped at 100vw), letterboxing on the left and right
(or top/bottom in extreme aspect). The leather-felt page background
behind the stage makes the bars look intentional.

The viewport meta tag is updated to disable user scaling
(`maximum-scale=1, user-scalable=no`), preventing pinch-zoom
interfering with drag-and-drop.

### 5. Visual smoke-test approach: computed-style assertions

Snapshot diffing across desktop-chrome and ipad-safari (webkit) is
brittle — sub-pixel font rendering and gradient interpolation differ
enough between engines that even with a generous threshold, the diff
is dominated by noise rather than meaningful regressions.

The Sprint 9 visual smoke test (`tests/e2e/visual.spec.ts`)
asserts structural facts instead:

1. Every theme gradient id is present in the SVG defs.
2. The first triangle's `fill` references a `g-point-...` gradient
   (not a flat hex).
3. The bar fill is `url(#g-bar)`, the frame fill is `url(#g-frame)`.
4. Page `background` computed style is non-white and matches the
   leather gradient signature.
5. Dice receive the `tumbling` class on a fresh roll.
6. The board carries `data-theme="traditional"`.

These catch the regressions a screenshot would: "the entire board
went green" fails (1)–(3); "the theme module is gone" fails (1);
"the tumble animation broke" fails (5). They don't fail on
sub-pixel anti-aliasing differences between Chrome and WebKit.

If a future sprint genuinely needs pixel snapshots, it can add them
on top — none of these assertions would conflict.

## Phase 2 hooks

The high-contrast theme arrives by:

1. Add `src/themes/highContrast.ts` exporting a `ThemeColors` literal.
2. Widen the `Theme` type in `src/state/settings.ts` to
   `'traditional' | 'high-contrast'`.
3. Add a `case 'high-contrast': return highContrastColors` to
   `getThemeColors`.
4. Update the Settings panel's read-only theme display to a real
   selector (one component change).

No board-level component changes.

Sound in Phase 2 already has its toggle wired (`Settings.soundEnabled`)
and a settings-note stub in the panel. Plumbing audio playback is
purely additive.

## Consequences

- The traditional theme palette and all gradient ids are public
  contract within the codebase. Renaming a gradient id breaks the
  matching component; tests catch this immediately.
- Animations are CSS-only, so they're disabled cleanly under
  `prefers-reduced-motion` and they don't add a single byte to the
  JS bundle.
- The viewport zoom lock prevents accidental pinch-zoom during drag,
  but also prevents users from manually zooming the page for
  vision-related needs. Phase 2's high-contrast theme is the
  intended remedy; full pinch-zoom support would interfere with the
  drag-and-drop UX and is out of scope for Phase 1.
- Coverage remains above 80% overall and ≥ 95% on pure modules.
  `src/themes/` lands at 100% line coverage from the new theme
  unit-test file.
