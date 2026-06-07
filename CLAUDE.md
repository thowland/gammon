# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

**Phase 1 status: complete.** All 11 sprints have shipped. The four-tier test suite, rules engine, AI strategies, traditional theme, persistence, and keyboard parity are in place.

**Phase 2 complete (2026-05-29).** All PRD §6 items closed:

- Doubling cube + Crawford / post-Crawford (ADR-0020); cube glyph IS the Double affordance (the original separate button was folded into the cube on user feedback).
- AI cube competence per difficulty (ADR-0021) via `cubeWinChance` proxy + per-strategy thresholds. A future rollout-based expert+ would override the same `shouldOfferDouble` / `shouldAcceptDouble` methods.
- Sound effects (ADR-0022): 18 synthesised WAV placeholders (replaceable by dropping files into `public/sounds/`), Web Audio engine with mute toggle, off by default.
- Theme system (ADR-0023): four themes (Classic / High contrast / Modern / Dark) driven by 38 CSS variables that flow through `useThemeEffect`. A fifth theme is a four-step workflow documented in `themes/index.ts`.
- Settings-panel polish: destructive Reset Stats confirmation dialog, helper text under the cube and match-length rows, theme-aware modal (previously walnut regardless of active theme), 44px-min row heights, win-rate stats display, full ARIA wiring.
- Jacoby rule: closed as N/A (ADR-0024) — would land alongside a future money-play mode.

PRD Appendix B documents the deviations and expansions.

**Phase 3 in progress.** First slice landed 2026-06-04: `ExpertPlusStrategy`, a 2-ply expectimax AI tier with a richer evaluator (containment, builders, Keith effective pip count, closeout proximity) and a tuneable-constants module at `src/ai/expertPlusConfig.ts`. Wins ~65% head-to-head vs. Expert over 40 seeded games; turn latency 30–50 ms (budget 1000 ms). See ADR-0025, sprint spec at `docs/sprint-12-expert-plus.md`, and PRD Appendix C for Phase 3 progress. Remaining Phase 3 items (full screen-reader support, money-play, stats dashboard, optional cross-device sync) are undecided.

**Tournament harness (2026-06-06).** A headless engine-vs-engine match driver (`src/ai/tournament.ts`) and CLI (`scripts/tournament.ts`, `npm run tournament`) measure relative strength between any registered `AIStrategy` instances using full match play with the cube + Crawford. Engines are looked up via a small registry (`src/ai/registry.ts`); the CLI's `--load <path>` flag dynamic-imports an external strategy file so new engines can be tournament-tested with zero changes to the app or persistence schema. Latest results: `expert-plus` 1745 Elo, `intermediate` 1548, `expert` 1497, `beginner` 1210 (100 matches/pairing, target 5). See `docs/extending-ai-engines.md` for the engine-development guide and `docs/tournament-results-2026-06-06.md` for the latest report.

**Speed-play tap input (2026-06-07, ADR-0026, schema v8).** New `Settings.speedPlayEnabled` (default `true`). One tap on a source point commits a single-die move using the **left** (next) die, falling back to the right die when the left can't move from there. Tapping the dice fires `FlipDice` to swap which die is "next" (no-op on doubles). Drag-and-drop still works (the speed-play commit waits for `pointerup`). Undo via the existing hamburger menu's "Undo last die". The dice tray shows the next die with a small ring; consumed dice render dimmed. New reducer actions: `SpeedPlayTap`, `FlipDice`. **Test-fixture note:** `tests/fixtures/state.ts#withRolledDice` defaults `speedPlayEnabled: false` so legacy click-and-click tests keep working; speed-play tests use `withRolledDiceSpeedPlay`.

## Versioning

The app version is single-sourced in **two** places kept in lockstep by a pre-commit hook: `package.json#version` and `src/version.ts#APP_VERSION`. The version is displayed in two UI surfaces — the bottom of the Settings panel and the About dialog (last item in the hamburger menu).

**Auto-bump is automatic** via `.husky/pre-commit` → `node scripts/bump-version.mjs`, which increments the patch number and re-stages both files. Every recorded commit ships a fresh patch version; you don't need to bump manually. If `git commit --amend` is used, the amended commit gets the next patch (we accept this minor non-monotonicity for simplicity). The script is idempotent within a single commit.

When tests assert on the version, match the shape (`/^\d+\.\d+\.\d+$/` or `Version \d+\.\d+\.\d+`), never a specific value — otherwise every commit breaks the test.

## What this project is

Gammon is a web-based, single-player backgammon game (human vs. computer). It ships as a static SPA with no backend. Target devices are desktop browsers and iPad — phones are out of scope.

**Read these documents before doing substantive work:**

- `PRD.md` — full product requirements, including rules, difficulty levels, UI elements, persistence, accessibility, and phasing.
- `IMPLEMENTATION_PLAN.md` — Phase 1 broken into 11 sprints, with scope, deliverables, definition of done, and recommended agent per sprint.
- `docs/architecture.md` — canonical reference for the implemented system: layer model, data flow, persistence, AI Strategy pattern, input pipeline, test architecture.
- `docs/extending.md` — practical how-tos for adding a theme, rule variant, UI component, e2e test, or schema bump.
- `docs/extending-ai-engines.md` — dedicated guide for AI engines: the `AIStrategy` contract, the registry, tournament-only experiments, and built-in difficulty tiers.

When the user asks for work, locate it in the sprint plan first; sprints are intentionally small. Most Phase 2 work is well-bounded by the existing seams (cube placeholder in `match.ts`, sound toggle in `Settings`, theme registry in `themes/index.ts`).

## Current state

Phase 1 has shipped to `master`. The infrastructure described in PRD §5.2 (Vite + React 19 + TypeScript strict, ESLint flat config, Prettier, Vitest, React Testing Library, Playwright with desktop Chrome + iPad-Safari emulation profiles, husky pre-commit) is in place and proven by the four-tier test suite.

Canonical commands (defined in `package.json`):

```
npm install              # install
npm run dev              # local dev server
npm run build            # production build
npm test                 # unit + integration + component (Vitest)
npm test -- <file>       # run a single test file
npm run test:watch       # Vitest in watch mode
npm run test:e2e         # Playwright (desktop Chrome + iPad-Safari emulation)
npm run lint             # ESLint + Prettier check
npm run lint:fix         # ESLint + Prettier autofix
npm run coverage         # coverage report (gate: 80% line, 95%+ on pure modules)
npm run typecheck        # tsc --noEmit
```

The package manager is **npm**, not pnpm — see `docs/decisions/0002-package-manager-npm.md`. Don't claim a command works without verifying.

## Architectural invariants (easy to break — please don't)

These are specified in the PRD/plan but worth surfacing because they're load-bearing across the whole project:

1. **Pure modules stay pure.** `src/rules/`, `src/ai/`, `src/dice/`, `src/state/` must contain no DOM access, no React, no `localStorage`, no `window`, no global side effects. They are the testable core. Reach for them from `src/ui/`, never the other way around.

2. **The AI cannot cheat — and this is enforced by structure, not discipline.** AI strategies access the rules engine only through its public API. They never see future dice rolls, never call the RNG directly, never read board internals not exposed by the rules module. If you find yourself wanting to give the AI a shortcut, stop and ask — that shortcut is the bug we are explicitly preventing.

3. **AI difficulty levels are the Strategy pattern.** Each level (`beginner`, `intermediate`, `expert`, `expert-plus`) is its own class implementing a common `AIStrategy` interface. Shared evaluation primitives live in `ai/heuristics.ts`. Engines are looked up via a small registry in `src/ai/registry.ts`; built-ins self-register on first import of `src/ai/index.ts`. Tournament-only experimental engines can be registered dynamically via the CLI's `--load` flag — see `docs/extending-ai-engines.md`.

4. **Pointer events, not HTML5 drag-and-drop.** The native HTML5 DnD API is broken on iOS Safari for our use case. All input — mouse, touch, drag, click — flows through pointer events on the SVG root. Both input modalities (click-to-move and drag-and-drop) share the same selection-and-commit state machine.

5. **Dice come from `crypto.getRandomValues`, with a seedable test mode.** `dice/rng.ts` is the single source. Tests inject a deterministic implementation. A statistical test (χ² over a large sample) lives in the test suite to catch regressions.

6. **Persistence is `localStorage`, schema-versioned.** Save after every committed turn. On load, mismatched schema → discard and start fresh. No backend, no accounts, no cross-device sync in Phase 1.

7. **Doubling cube is opt-in (Phase 2 shipped).** The cube is off by default via `Settings.cubeEnabled`. When off, the cube glyph and offer/accept/drop dialogs are entirely hidden and the reducer rejects cube actions. The cube glyph on the bar is the click target for offering a double — there is no Double button. AI cube competence per difficulty is via `shouldOfferDouble` / `shouldAcceptDouble` on `AIStrategy`, backed by a `cubeWinChance` proxy in heuristics. See ADR-0020 (mechanics) and ADR-0021 (AI competence).

## Per-sprint Definition of Done

A sprint is **not done** until:

1. ≥ 80% line coverage across the codebase. Pure modules target ≥ 95%.
2. All tests pass (unit, component, integration, e2e), not just those touched in the sprint.
3. Every file lints cleanly under the project ESLint + Prettier configuration.
4. Any guess made under uncertainty is logged in the decision log (see below).
5. Code is committed to `master`.

Obsolete tests may be removed, but coverage must still hit the bar — that often means writing replacement tests in the same sprint.

## Decision log

Location: `docs/decisions/`

- `docs/decisions/log.md` — running index, one line per decision (date, title, status).
- `docs/decisions/NNNN-slug.md` — one ADR-style file per non-trivial decision (context, options, decision, consequences).

When you're stuck or making a non-obvious call, the rule is: pick the most reasonable option, log the call (with alternatives considered), and keep moving. Sprints must not stall on a decision that can be revisited.

## Commit and rollback policy

- **Direct commits to `master`.** No feature branches in Phase 1. No CI yet.
- **At least one commit per sprint, more is fine.** Each commit should leave the working tree in a state where tests pass and lint is clean, even if the sprint is mid-flight.
- **Many small granular sprints with cheap rollbacks** is the explicit strategy. If a sprint goes sideways, prefer reverting the sprint's commits over patching forward.

## Working with agents

The implementation plan names a primary agent per sprint. Honour it: `backend-api-engineer` owns rules/AI work, `senior-frontend-engineer` owns React/SVG/input, `senior-test-engineer` owns the test harness and coverage, `ui-design-specialist` reviews visual/a11y, `technical-documentation-writer` runs the final sprint. Agents get a self-contained brief with the relevant PRD/plan sections — they have not read this conversation.
