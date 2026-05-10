# Gammon — Phase 1 Implementation Plan

**Status:** Draft v1
**Last updated:** 2026-05-09
**Companion to:** `PRD.md`

## Approach

Phase 1 is broken into **11 small, cohesive sprints**. Sprint 1 builds infrastructure. Sprint 2 is a walking skeleton — the thinnest end-to-end slice through every layer (rules / game state / input / presentation). Sprints 3–10 thicken each layer in turn, each ending with a system that's measurably more capable than the one before. Sprint 11 is documentation.

Work is committed directly to `master`. Each sprint may have multiple intermediate commits, but a sprint is not "done" until its definition-of-done bar is met and a final sprint-closing commit lands. Sprints are intended to be small enough that rolling one back is cheap.

## Definition of Done — applies to every sprint

A sprint is complete only when **all** of the following hold:

1. **Coverage:** ≥ 80% line coverage across the whole codebase. Pure modules (`rules/`, `ai/`, `dice/`, `state/`) target ≥ 95%. If a sprint removes obsolete tests, it must add new ones to keep coverage at the target.
2. **All tests pass** — unit, component, integration, and e2e — regardless of whether they were touched this sprint.
3. **All files lint cleanly** under the project's ESLint + Prettier configuration.
4. **Decision log updated** — any guess made under uncertainty is logged at `docs/decisions/log.md` (or a new ADR file) for later review.
5. **Committed to `master`** with a clear sprint-closing message.

## Decision log

Location: `docs/decisions/`

- `docs/decisions/log.md` — running index, one line per decision (date, title, status).
- `docs/decisions/NNNN-slug.md` — one ADR-style file per non-trivial decision (date, context, options considered, decision, consequences).

When stuck, the rule is: pick the most reasonable option, log the call (linking the alternatives considered), and keep moving. A sprint must not stall on a decision that can be revisited.

## Agent delegation strategy

Sprints are designed so that each phase of work has a natural owning agent. The orchestrator (the human running the project, or Claude in agentic mode) delegates the bulk of each sprint to the named agent and reviews the output before sprint close.

| Concern | Primary agent |
|---|---|
| Project scaffolding, tooling, lint/test/playwright setup | `senior-test-engineer` (test harness) + `senior-frontend-engineer` (build/lint) |
| Rules engine and AI logic (pure TS modules) | `backend-api-engineer` |
| React components, SVG board, input handling, animations | `senior-frontend-engineer` |
| Comprehensive testing per sprint | `senior-test-engineer` |
| Visual / accessibility / theme work | `ui-design-specialist` (review) + `senior-frontend-engineer` (implementation) |
| Documentation sprint | `technical-documentation-writer` |
| Open-ended research or codebase exploration | `Explore` or `general-purpose` |

Agents are invoked with a self-contained brief that includes the sprint's goal, scope, deliverables, and the relevant sections of `PRD.md` / `IMPLEMENTATION_PLAN.md`.

---

## Sprint 1 — Infrastructure

**Goal:** a project skeleton with all four test tiers wired and proven by trivial smoke tests, lint/format enforcement, and a clean directory layout matching the PRD.

**Scope**

- Vite + React 19 + TypeScript (strict mode) project scaffold.
- ESLint (flat config) + Prettier + `@typescript-eslint`. Reasonable defaults — no exotic rules.
- Vitest for **unit tests** (pure modules) and **integration tests** (modules composed together, no DOM).
- React Testing Library for **component / functional tests** (DOM, no e2e).
- Playwright for **e2e tests** with desktop Chrome and iPad-Safari emulation profiles.
- `c8` / Vitest built-in coverage with reporter; coverage threshold gate at 80%.
- Husky + lint-staged for pre-commit `lint` + `typecheck` (no CI yet, so pre-commit catches regressions locally).
- Directory scaffold per PRD §5.2 (`src/rules/`, `src/ai/`, `src/dice/`, `src/state/`, `src/ui/`, `src/themes/`).
- `docs/decisions/log.md` initialised.
- `README.md` with: project description, dev commands (`dev`, `build`, `test`, `test:e2e`, `lint`, `coverage`), tooling links.
- One smoke test per tier — each test does the minimum needed to prove the harness runs:
  - Unit: a trivial function with one assertion.
  - Component: render a `<Hello />` component and assert text.
  - Integration: compose two modules and assert one fact.
  - E2E (Playwright): load `/`, assert page title, on both desktop Chrome and iPad-Safari emulation.

**Deliverables**

- A repo where `npm install && npm test && npm run test:e2e && npm run lint` all pass.
- A "Hello, Gammon" page that renders.
- ADR-0001: tooling choices (Vite, React, TS strict, Vitest, Playwright, ESLint flat).

**Definition of done**

Standard DoD. Coverage will be high in Sprint 1 because there's almost no code; the threshold gate is what we're proving works.

**Recommended agent:** `senior-test-engineer` (test harness setup, Playwright config) collaborating with `senior-frontend-engineer` (Vite/React/lint config). One serial pass — test engineer first to install harnesses, frontend engineer to wire them into the build and verify.

---

## Sprint 2 — Walking skeleton (functional system milestone)

**Goal:** the thinnest possible end-to-end slice. Renders an initial-position board, rolls dice, lets the user move a checker by both input methods, persists state. **No rule enforcement** yet — any move on the board is allowed. This is the milestone after which the system is "functional" per the user's requirement.

**Scope**

- `rules/board.ts`: data model for the 26-position board (24 points + bar + off, per side) and the standard starting layout.
- `rules/notation.ts`: stub.
- `dice/rng.ts` and `dice/dice.ts`: roll two dice using `crypto.getRandomValues`; deterministic seeded mode for tests.
- `state/game.ts`: minimal turn state (whose turn, current dice, board), reducer pattern, no rule validation.
- `state/persistence.ts`: serialise/deserialise state to/from `localStorage` with a schema version.
- `ui/Board.tsx`, `Point.tsx`, `Checker.tsx`, `Bar.tsx`, `OffTray.tsx`, `DiceTray.tsx`: SVG board that renders the initial position, a `Roll` button, and the dice.
- Pointer-event-based input handler at the SVG root supporting **both** click-to-select / click-to-place and drag-and-drop (any source point → any destination point, no validation). Source-tap-twice cancels selection.
- One Playwright e2e test that:
  1. Loads the page.
  2. Clicks Roll.
  3. Performs a checker move via click-and-click.
  4. Reloads and confirms the move persisted.
  5. Repeats with a drag-and-drop move.

**Deliverables**

- Visible, interactive backgammon board.
- Round-tripping save/load.
- ADR-0002: state-management choice (likely `useReducer` + Context, or Zustand — pick whichever the agent recommends and document why).

**Definition of done**

Standard DoD. **After this sprint, a human can interact with the app**, even though the rules engine doesn't yet enforce legality.

**Recommended agent:** `senior-frontend-engineer` for the UI and input handling, with `backend-api-engineer` for the board model and persistence. Run sequentially — model first, then UI consumes it.

---

## Sprint 3 — Rules engine: legal movement and bar entry

**Goal:** the rules engine generates legal moves and the UI rejects everything else. Bar entry is enforced.

**Scope**

- `rules/moves.ts`: per-die legal-move generation. Direction enforced per side. Range = die value. Cannot land on a point with two or more opposing checkers.
- Tap-to-show-legal-destinations: tapping a checker highlights only the legal targets given the remaining dice. (UI helper consuming `rules/moves.ts`.)
- Bar entry: a player with checkers on the bar must enter all of them before any other move is legal. A die that cannot enter is forfeit (skipped).
- Forced-move-higher-die: when only one of two dice can be played, it must be; when either alone is playable but not both, the higher die must be played when possible.
- UI rejects illegal placements (no-op, return checker to source).
- Unit tests covering: one-die generation, blocked points, direction, bar priority, "must play higher die" cases.

**Deliverables**

- A board where only legal moves succeed.
- ADR if the agent encounters edge cases worth recording.

**Definition of done**

Standard DoD. The board cannot be put into an illegal position via the UI.

**Recommended agent:** `backend-api-engineer` for the rules engine; `senior-test-engineer` reviews the test set for completeness. `senior-frontend-engineer` wires highlighting into the UI.

---

## Sprint 4 — Rules engine: hitting, dance, full-turn legality

**Goal:** hitting works, the closed-board "dance" is handled, and the engine generates full *turn plays* (sequences of dice usage), not just per-die moves. This is the foundation for Show Moves and the AI.

**Scope**

- Hitting: landing on a single opposing checker sends that checker to the bar.
- Dance: if a player on the bar cannot enter on any rolled die (because all six home-board points are blocked), the turn is forfeit.
- Full-turn legal-play generation: enumerate all legal sequences of dice usage for a given (board, dice) pair, including the higher-die-must-be-played rule applied at the *turn* level (not per-die). This requires recursive search through dice orderings.
- Doubles: dice value plays four times, modelled cleanly in turn-play generation.
- Show Moves overlay (rules side): API returns the canonical set of distinct *resulting positions* with one path each. UI side comes in Sprint 8.
- Heavy unit testing — this is the densest rules logic in the engine.

**Deliverables**

- Full turn-play generator with comprehensive tests.
- Hitting visible on the board (sent checker appears on the bar; UI animation comes in Sprint 9).

**Definition of done**

Standard DoD. The engine returns all and only legal turn plays for any (board, dice) combination — verified against a curated set of textbook positions.

**Recommended agent:** `backend-api-engineer`, with `senior-test-engineer` building out the position-fixture library.

---

## Sprint 5 — Rules engine: bear-off and win conditions

**Goal:** games can finish.

**Scope**

- Bear-off legality: only when all 15 checkers are in the home board.
- Bear-off mechanics including the overshoot rule (a die higher than the highest occupied point bears off the highest checker).
- Win detection: normal (1 point), gammon (2 points — opponent has borne off zero), backgammon (3 points — opponent has zero borne off AND a checker on the bar or in the winner's home board).
- Game-over flow in `state/game.ts`: lock the board, surface the result.
- UI surface for game over: a simple "You won / You lost — N points" panel with a "New Game" button. Polish comes in Sprint 8.

**Deliverables**

- A complete, finishable backgammon game against a stub AI that simply skips (this is enough to play through bear-off if you arrange the position; full AI arrives next sprint).
- Tests for bear-off edge cases (overshoot from each point, last-checker-in-zero-pip), gammon vs. backgammon distinction.

**Definition of done**

Standard DoD. A scripted Playwright test plays through a contrived end-game position and observes the game-over panel.

**Recommended agent:** `backend-api-engineer` + `senior-test-engineer`.

---

## Sprint 6 — AI strategies and turn lifecycle

**Goal:** real opponents at three difficulty levels. End-to-end playable game against a non-cheating computer.

**Scope**

- `ai/strategy.ts`: the `AIStrategy` interface as specified in PRD §5.4.
- `ai/heuristics.ts`: shared evaluation primitives — pip count, blot exposure, point-making, prime-detection, race-vs-contact judgement.
- `ai/beginner.ts`, `ai/intermediate.ts`, `ai/expert.ts`: three strategies with the tuning from PRD §3.2.
- Turn lifecycle in `state/game.ts`: clean handoff player → AI → player; AI calls into the rules engine through the same public API as the human player (architecturally enforces "AI cannot cheat").
- `Done`, `Undo last die`, `Reset turn` buttons fully wired (the rules-engine support is already present from Sprint 3–4; this sprint exposes them in the UI).
- Tests:
  - AI plays only legal moves (property-based: roll random board × random dice × strategy → result is legal).
  - Each strategy produces noticeably different move distributions on the same fixture set.
  - The AI never reads the RNG except via the rules engine's public API.

**Deliverables**

- A complete, fully playable single game against any of the three difficulty levels.

**Definition of done**

Standard DoD. A Playwright test plays a full game against the beginner strategy from start to bear-off and observes a game-over result.

**Recommended agent:** `backend-api-engineer` for strategies; `senior-test-engineer` for the property-based legality tests; `senior-frontend-engineer` for the turn-lifecycle UI wiring.

---

## Sprint 7 — Match play and scoring

**Goal:** play matches to a configurable target.

**Scope**

- `rules/match.ts`: match state, target score, score accumulation, gammon/backgammon multiplier (cube multiplier deferred to Phase 2 — placeholder for `cubeValue = 1`).
- New-game flow within a match (auto-start next game; preserve match score).
- Match-over flow (final scoreboard; "New Match" button).
- Scoreboard UI showing current score and target.
- Match-length selection at game start (default 7, configurable).
- Tests covering single-game vs. match flow and the gammon/backgammon scoring math.

**Deliverables**

- Full match-to-N playthrough working end to end.

**Definition of done**

Standard DoD. A Playwright test plays a contrived 1-point match (target = 1) and observes match-over.

**Recommended agent:** `backend-api-engineer` for match logic; `senior-frontend-engineer` for scoreboard and flow.

---

## Sprint 8 — Supporting UI elements

**Goal:** all the around-the-board UI from PRD §3.6.

**Scope**

- Pip count display (toggleable in settings).
- Dice display: current roll prominent; opponent's previous roll lingers briefly.
- Move log side panel with standard notation (e.g., `8/5 6/5`).
- **Show Moves** overlay button (rules-engine hook ready since Sprint 4): displays all distinct legal resulting positions with arrows.
- **Resign** button: confirmation dialog → opponent wins (1 point, normal-win for v1).
- Settings panel: difficulty, match length, theme placeholder, pip-count toggle, sound toggle (sound itself is Phase 2).
- Rules help screen (`?` button) — static markdown-rendered content.
- Local stats: games played per difficulty, win rate. Surfaced in settings panel.
- Component tests for each UI element.

**Deliverables**

- Feature-complete UI with all the pieces a player would expect.

**Definition of done**

Standard DoD. Component tests cover each new UI piece; e2e test verifies Show Moves draws expected destinations on a fixture position.

**Recommended agent:** `senior-frontend-engineer` for components, with `ui-design-specialist` reviewing layout and information hierarchy.

---

## Sprint 9 — Visual polish and animations

**Goal:** the board looks good, motion is smooth, and the experience holds up on iPad and desktop alike.

**Scope**

- Final traditional theme: wood-grain board, ivory and dark-brown checkers, leather background, considered colour palette including colourblind-friendly checker contrast.
- Smooth checker slide animations (~150 ms) via SVG transforms or CSS transitions.
- Dice tumble animation on roll.
- Hit-to-bar animation (sent checker visibly travels to the bar).
- Turn-handoff visual cue (subtle).
- Layout tuned for landscape on both 1024-wide iPads and ≥ 1280-wide desktops; portrait letterboxes gracefully.
- `<meta viewport>` configured to disable user-scalable zoom during play.
- Component tests verify animation hooks fire; visual regression smoke test (Playwright screenshot diff) on the initial position.

**Deliverables**

- A board that looks finished.
- ADR documenting any animation library choice (or "vanilla CSS/SVG transitions, no library").

**Definition of done**

Standard DoD plus a manual visual review (the orchestrator opens the app on at least one desktop browser and one iPad-emulator profile and signs off).

**Recommended agent:** `ui-design-specialist` (palette, layout, design review) + `senior-frontend-engineer` (implementation).

---

## Sprint 10 — Accessibility and verification

**Goal:** keyboard parity, colour-blindness considered, dice fairness statistically verified, iPad e2e coverage.

**Scope**

- Keyboard navigation: Tab/Shift-Tab between selectable points, Enter to select, arrow keys / Esc to cancel; full game playable via keyboard alone.
- Colourblind-friendly verification: test under simulated deuteranopia/protanopia; adjust checker contrast / add subtle pattern if needed.
- Touch-target audit: every interactive element ≥ 44×44 px effective on iPad.
- Dice fairness statistical test: deterministic seeded RNG fixture replaying through a wrapper; over a large sample (e.g., 100 000 rolls) verify uniform face distribution and even doubles rate (χ² test).
- Playwright e2e expanded: full-game test on iPad-Safari emulation profile with both touch input and a keyboard-only run on desktop.
- Accessibility lint pass with `eslint-plugin-jsx-a11y` (already enabled from Sprint 1; this sprint clears any deferred warnings).

**Deliverables**

- Keyboard-only and touch-only full-game playthroughs both working.
- Dice fairness test in CI-equivalent (since no CI yet, in the local `npm test` set).

**Definition of done**

Standard DoD. Cross-input-modality e2e tests pass on both browser profiles.

**Recommended agent:** `senior-test-engineer` (statistical test, e2e expansion), `senior-frontend-engineer` (keyboard nav implementation), `ui-design-specialist` (colourblind review).

---

## Sprint 11 — Documentation

**Goal:** another developer can pick up the codebase and extend it without the original authors.

**Scope**

- Top-level `README.md` rewritten: product description, screenshots, dev quickstart, architecture overview, link to PRD and this plan.
- `docs/architecture.md`: how the layers fit together; module map; data flow for a single turn; how persistence works.
- `docs/extending.md`: how to add a new AI strategy (Strategy pattern instructions), how to add a new theme, how to extend the rules engine for a variant, how to add a new UI component.
- Per-module `README.md` in `src/rules/`, `src/ai/`, `src/dice/`, `src/state/` summarising what the module does and listing its public API.
- TSDoc on every exported symbol.
- A consolidated `docs/decisions/log.md` with all ADRs from the project, sorted and indexed.
- Update `PRD.md` to reflect any deviations decided during the build.
- Final pass through this plan to mark deviations and capture lessons.

**Deliverables**

- A documentation set sufficient for onboarding.

**Definition of done**

Standard DoD plus a "fresh-eyes" review: an unfamiliar agent (`Explore` or `general-purpose`) reads the docs and reports whether it could find the answers to a curated list of questions ("how do I add a new difficulty level?", "where is the bar-entry rule enforced?", "how is the dice RNG injected for tests?").

**Recommended agent:** `technical-documentation-writer`, with a final review pass by `Explore` to validate discoverability.

---

## Risks and mitigations

- **Rules-engine completeness.** Backgammon has corner cases (must-play-higher-die, dance vs. partial dance, bear-off overshoot interactions) that are easy to under-test. Sprint 4 carries the heaviest test load on purpose; budget for it.
- **AI tuning.** The percentages in PRD §3.2 are estimates. Sprint 6 ends with the strategies *implemented*, not necessarily *tuned*. Tuning may need a follow-up touch in Sprint 8 or 10 once the UI is polished enough to playtest comfortably.
- **iPad input.** Pointer events generally Just Work, but iOS Safari has historically had quirks (preventDefault on touchmove, gesture interception). Sprint 2 includes an iPad-Safari Playwright test specifically to flush these out early. If Sprint 2 reveals platform-specific issues, log to the decision log and address before Sprint 3.
- **Coverage on UI components.** The 80% threshold is achievable but requires intentional component tests. Sprint 8 is where this risk peaks; budget time for RTL tests in addition to e2e.
- **Sprint scope creep.** If a sprint exceeds its scope, prefer to split rather than to extend. Many small sprints are explicitly the strategy.

## Appendix A — Deviations from the original plan (Phase 1 close)

This appendix is added at the end of Sprint 11 to capture the cases where what shipped diverged from this plan's per-sprint scope. The deviations are minor; every Phase 1 acceptance criterion in PRD §7 was met, and each deviation is logged here so future contributors know the docs and the code are in sync.

- **Sprint 1 — Tooling: npm chosen over pnpm.** The plan was tooling-agnostic on package manager. We picked npm (ADR-0002) for fewer Husky/lint-staged compatibility surprises in a single-package project.
- **Sprint 2 — State management: `useReducer` + Context, not Zustand.** The plan listed both as candidates; we went with React's built-ins (ADR-0003).
- **Sprint 3 — Coordinate convention.** Direction conventions were left open; the engine commits to white 24 → 1, black 1 → 24, white bears off from 1..6. ADR-0004.
- **Sprint 4 — Turn-play search algorithm and dedup.** The plan describes the must-use-max-dice and forced-higher-die rules; the implementation uses a depth-first search with a stable-key board dedup (collapses paths to the same resulting position). ADR-0005 captures the algorithm + the schema bump v1 → v2.
- **Sprint 5 — Game-over panel polish landed early.** The plan scoped only a "simple panel" and earmarked polish for Sprint 8. The version that landed in Sprint 5 was already good enough; Sprint 8 kept it instead of replacing it. Bear-off API split into `src/rules/bearOff.ts` rather than living inside `moves.ts`. ADR-0006 (also schema bump v2 → v3 for `gameResult`).
- **Sprint 6 — In-flight turn history persisted.** The plan didn't specify whether `turnSnapshots` would survive a reload; we chose to persist them so a mid-turn refresh resumes the same partial play. Schema bump v3 → v4. ADR-0007.
- **Sprint 7 — Cube placeholder added.** The plan deferred the cube to Phase 2; we shipped a `cubeValue: 1` literal in `MatchState` and an explicit `× cubeValue` multiplication so Phase 2 doesn't change the schema or the formula. `NewGame` vs. `NewMatch` semantics + `SetMatchTarget` mid-match gating documented in ADR-0008. Schema bump v4 → v5.
- **Sprint 8 — Show Moves: arrows per representative path.** The plan said "draws all legal moves on the board"; the implementation draws one arrow per *distinct resulting position* (multiple paths to the same end-state would be visually identical). ADR-0009. Schema bump v5 → v6 to add settings + stats + move log + previous dice + per-turn move tracking.
- **Sprint 8.5 — `addInitScript` for e2e seeding.** Not in the original plan; landed as a stability fix. The Sprint 8 e2e suite was flaky on the iPad-Safari profile because `setItem` + `reload` raced against `GameProvider`'s mount-side `saveEffect`. The fix is purely test-side; production behaviour is unchanged. ADR-0010.
- **Sprint 9 — No animation library, system fonts, computed-style verification.** The plan mentioned "vanilla CSS/SVG transitions" as one option; we confirmed no library was needed. ADR-0011 also captures the choice of system-font stacks (offline-first invariant) and the swap from pixel-snapshot regression tests to computed-style assertions.
- **Sprint 10 — Keyboard tab order: point 24 → 1, then bar, then off.** A "by-side" alternative was considered and rejected. ADR-0012 captures the choice plus the dice-fairness sample size and seed.
- **Sprint 11 — This sprint.** Documentation pass. New files: `docs/architecture.md`, `docs/extending.md`, six per-module READMEs (`src/{rules,ai,dice,state,ui,themes}/README.md`). Top-level `README.md` rewritten. TSDoc reviewed across pure-module exports. CLAUDE.md freshened to past-tense reality. PRD and this plan get appendices like this one. No code changes, no test changes.

The full ADR set lives in `docs/decisions/` with a chronological index in `docs/decisions/log.md`.
