# ADR-0013 — AI move pacing and preview cue

- **Date:** 2026-05-09
- **Status:** Accepted
- **Sprint:** post-Phase-1 polish (UX feedback)

## Context

Phase 1 shipped with `animationDurations.checkerSlideMs = 150 ms`
(ADR-0011) and the AI driver in `GameProvider.tsx` chained
`setTimeout`s at a constant `aiMoveDelayMs = 250 ms` per move
(ADR-0007 §8). After play-testing, the user reported that the
computer opponent's moves were too fast to track: a multi-move turn
flashed through the board before the eye could follow which checker
was moving where.

Two paths were considered to fix the experience:

- **A.** A user-facing settings panel with an AI-speed slider.
- **B.** A single, slightly slower default with an explicit visual
  cue on the source-and-destination of each AI move.

The user explicitly rejected (A): a slider is a configuration knob
that hides a UX problem behind opt-in, and most players will leave
the default. (B) addresses the real complaint — "I can't see what
the AI is doing" — directly. This ADR records the (B) choices.

## Decisions

### 1. New per-AI-move cycle: FLASH + SLIDE + HOLD = 700 ms

The AI driver now runs each move through three phases:

| Phase                  | Duration | What happens                                                                                                                                    |
| ---------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| FLASH (source preview) | 150 ms   | A coloured ring appears around the source point so the human notices "this is the checker that's about to move." No reducer dispatch — UI only. |
| SLIDE (checker move)   | 350 ms   | `MoveChecker(from, to)` dispatched. The `<Checker>` component's CSS transition on `transform` interpolates the position over the slide.         |
| HOLD (destination)     | 200 ms   | A gentler ring appears around the destination point so the eye can settle on where the checker landed.                                          |

Total: **700 ms per move**, with `--gammon-anim-checker-slide` bumped
from 150 ms to 350 ms in `styles.css` and the matching
`animationDurations.checkerSlideMs` constant in `traditional.ts`.

The single tunable surface remains `aiMoveDelayMs` (the prop on
`<GameProvider>`) — its default goes from 250 to 700. Internally the
provider scales FLASH (150) / SLIDE (350) / HOLD (200) linearly with
that prop, so:

- `aiMoveDelayMs={0}` (the test value) collapses every phase to zero
  and runs the whole AI turn in a single tick. Tests pre-dating this
  ADR did not need to change.
- `aiMoveDelayMs={350}` (half-speed) collapses to 75 / 175 / 100.
- `aiMoveDelayMs={700}` (default) is the documented 150 / 350 / 200.

### 2. Hit-to-bar duration is **not** changed

`--gammon-anim-hit-to-bar` stays at 250 ms. The hit travel co-occurs
with the hitting checker's slide; lengthening the hit to match the
new 350 ms slide would overshoot the visual settle. Hit-to-bar is a
secondary cue and a short, snappy animation reads better than a
long, drifting one. `animationDurations.hitToBarMs` is now
intentionally **shorter** than `checkerSlideMs`, reversing the
Sprint-9 invariant that hit was always the longer of the two —
documented in the test (`tests/unit/themes.test.ts`).

### 3. Dice tumble (400 ms) is unchanged

The dice tumble animation runs once on a fresh roll. The user's
complaint was about move-tracking, not about dice; touching the
dice animation here would be unrelated scope.

### 4. AI-preview state lives in **local provider state**, not the reducer

The AI-preview cue is **ephemeral viewer feedback**: it is a coloured
ring rendered on top of a point, with a lifetime under one second.
It has:

- no behavioural effect on the game (the rules engine never sees it);
- no value in the persisted state (refreshing the page mid-AI-turn
  would end the AI turn cleanly anyway, since the AI driver re-runs
  on mount when `sideToMove !== humanSide`);
- no test value as part of the reducer's action contract (a reducer
  test asserting "after MoveChecker, the AI preview is on the
  destination" is a tautology — the UI sets the preview; the reducer
  doesn't).

Putting it in the reducer would force a `SCHEMA_VERSION` bump (v6 →
v7) and a corresponding `loadGame` discard for every existing
saved game on the planet — a heavy cost for a frame's worth of
animation state.

Concrete shape:

```ts
// src/ui/AIPreviewContext.tsx
export interface AIPreview {
  readonly kind: 'source' | 'destination';
  readonly position: Position; // current point to highlight
  readonly from: Position;
  readonly to: Position;
}
export const AIPreviewContext = createContext<AIPreview | null>(null);
export function useAIPreview(): AIPreview | null { ... }
```

`GameProvider` owns the state via `useState<AIPreview | null>(null)`,
sets it during the AI driver's per-move cycle, and exposes it through
`AIPreviewContext`. `Point.tsx` reads the context and renders the
overlay rect when its `index` matches `aiPreview.position`.

The provider hierarchy is:

```
<GameContext.Provider>
  <AIPreviewContext.Provider>
    {children}
  </AIPreviewContext.Provider>
</GameContext.Provider>
```

This keeps `GameContext` consumers (which re-render on every state
change) untouched by the cue, and lets future fine-tuning of the cue
ride entirely on the inner context.

### 5. Visual style — distinct from selection / legal-target accents

The traditional theme already uses two highlight colours for
user-driven cues:

- **Selection** — warm gold (`accent.selection: #f4d35e`) on the
  point's stroke when the human selects a source.
- **Legal target** — sage green (`accent.legalTarget: #7fb069`) as a
  small ring at the centre of the triangle.

The AI preview must visually read as "this is the AI's
attention-grab," not "you selected this." We picked **cyan-blue**
(`#4cc4ff`, exposed as the `--gammon-ai-preview-color` CSS custom
property) — a hue distinctly outside the warm-gold / sage-green pair
already in use, with sufficient luminance contrast against the wood
backgrounds and good legibility under deuteranopia / protanopia
simulation.

The cue is a **stroked rectangle** covering the point's column,
rather than the point's filled triangle outline (selection) or
centre-of-triangle ring (legal target). Three different shapes for
three different meanings.

Animation:

- `gammon-ai-preview-source-pulse` — 0% to 100% over `--gammon-anim-ai-preview-flash`
  (150 ms), going from invisible/hairline to opacity 0.95 / stroke 4 px
  to a held opacity 0.7 / 3 px.
- `gammon-ai-preview-destination-pulse` — same duration mapping over
  `--gammon-anim-ai-preview-hold` (200 ms), gentler at 0.85 / 3 px →
  0.6 / 2.5 px.

Both are disabled under `prefers-reduced-motion: reduce` (the cue
still appears statically, since it's a stroked rect with a static
fallback opacity, but the keyframe pulse is muted). This honours
ADR-0011's reduced-motion contract.

### 6. AI-only — never on human moves

The cue applies to AI moves only. Humans direct their own
attention; adding the same flash to their selections would conflict
with the existing selection (gold) accent and add visual noise. The
implementation is naturally AI-only because `GameProvider` only sets
`aiPreview` from inside its AI driver effect; nothing in the
human-input pipeline (`Board.tsx` pointer / keyboard handlers,
`SelectSource` reducer branch) touches it.

### 7. Test surface — `data-ai-preview` attribute

Both the `<g>` containing the point and the inner overlay `<rect>`
carry `data-ai-preview="source" | "destination" | ""` so component
and e2e tests can assert the cue without depending on CSS computed
styles. The component test
`tests/component/AIPreview.test.tsx` covers:

- A flashing source appears during an AI move.
- The cue clears once the AI hands control back.
- No AI cue appears during human moves.
- The overlay's stroke uses `var(--gammon-ai-preview-color, #4cc4ff)`
  (i.e., the dedicated CSS variable, not a hex literal that would
  collide with selection / legal-target).

### 8. Cleanup contract for the per-move cycle

The new effect collects every `setTimeout` it schedules into a
`timers` array and a `cancelled` flag. On effect teardown
(unmount, `aiMoveDelayMs` change, `sideToMove` flipping back to
human, `gameResult` becoming non-null) the cleanup function:

1. sets `cancelled = true` (any in-flight timer that has already
   fired but not yet executed will short-circuit on entry);
2. clears every scheduled timer via `clearTimeout`;
3. sets `aiPreview` to null (clears any visible cue);
4. flips `aiInFlightRef.current = false` (so the next legitimate
   AI turn starts cleanly).

The previous Sprint-6 implementation only had (1), (2), and (4); the
preview-clearing in (3) is new. This means a NewGame reset, a
Resign, or an unmount mid-turn no longer leaves a stale highlight.

## Alternatives considered

- **A. Settings-panel speed slider.** Rejected by the user. Hides a
  UX problem behind a configuration switch; doesn't address the
  underlying "I can't see what the AI is doing" complaint.
- **B. Just slow the slide globally.** A 350 ms slide alone helps
  but the eye still doesn't know which point to look at _before_ the
  slide starts. The flash is what tells the eye where to point.
- **C. Speech bubble / overlay arrow indicating the AI's intended
  move.** Higher fidelity but high implementation cost; the
  point-highlight is sufficient.
- **D. Keep the preview state in the reducer (schema bump v6 → v7).**
  Conceptually clean (single source of truth) but the cost — a
  global `loadGame` discard wiping every save in the wild — is
  disproportionate to the benefit. The cue has no game-logic
  meaning; the reducer is not the right home for it.

## Consequences

- `src/themes/traditional.ts` adds two new fields to
  `animationDurations` (`aiPreviewFlashMs`, `aiPreviewHoldMs`) and
  bumps `checkerSlideMs` to 350.
- `src/styles.css` adds two CSS variables, two keyframes, and two
  classes for the source / destination pulse, plus extends the
  `prefers-reduced-motion` block.
- `src/ui/AIPreviewContext.tsx` is a new file — a one-screen
  context module.
- `src/ui/GameProvider.tsx` restructures the AI driver around
  FLASH/SLIDE/HOLD phases and wraps children in
  `<AIPreviewContext.Provider>`.
- `src/ui/Point.tsx` reads `useAIPreview()` and renders the overlay
  rect when its index matches.
- `tests/component/AIPreview.test.tsx` is a new component test file
  covering the cue.
- `tests/unit/themes.test.ts` updates the duration assertions.
- `tests/e2e/ai.spec.ts` bumps two `side-to-move` waits from 10 s
  to 15 s to comfortably absorb the new ~700 ms-per-move cadence.
- No schema bump. No reducer change. No persistence change. No rules /
  AI / dice change.
- Coverage stays > 97% overall and 100% on `src/themes/`.
