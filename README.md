# Gammon

A web-based, single-player backgammon game. Human vs. computer, three difficulty levels, ships as a static SPA with no backend. Runs in evergreen desktop browsers and on iPad.

## What Gammon is

Gammon is a polished single-player backgammon experience for players who already know the game and want a clean, non-cheating computer opponent of selectable strength. The full standard rules are enforced — hitting, bar entry, the closed-board dance, forced-higher-die, gammon and backgammon scoring, and overshoot bear-off. The board renders in SVG with smooth checker animations, accepts both pointer and keyboard input, and saves your match to `localStorage` between sessions. There is no backend, no account, and no network dependency once the app is loaded.

## Project status

**Phase 1 is complete.** Every Phase 1 acceptance criterion in [`PRD.md`](./PRD.md) §7 is met: full rules engine, three AI strategies, click-and-drag-and-keyboard input, save/resume, match play, traditional theme, animations, dice fairness verified statistically.

**Deferred to Phase 2:** the doubling cube (Crawford / Jacoby / take-drop), sound effects, and the high-contrast theme. The codebase carries a `cubeValue: 1` placeholder and a `soundEnabled` settings toggle so Phase 2 can land without churning persistence schemas. See [`PRD.md`](./PRD.md) §6 for phasing detail.

## Key features (Phase 1)

- Full backgammon rules engine: legal-move generation, hitting, bar entry, dance forfeit, must-use-max-dice, forced-higher-die, bear-off with overshoot, gammon / backgammon classification.
- Three AI difficulty levels behind a common `AIStrategy` interface — Beginner, Intermediate, Expert (PRD §3.2).
- Three input modalities — click-and-click, drag-and-drop, and full keyboard navigation — sharing one selection state machine.
- **Show Moves** overlay: arrows showing every distinct legal resulting position for the current roll.
- Save / resume: every committed turn persists to `localStorage`; closing and reopening the tab resumes mid-match.
- Match play to a configurable target (default 7), with gammon (×2) and backgammon (×3) scoring.
- Pip count, move log in standard backgammon notation, scoreboard, settings panel, rules help screen, resign with confirmation, per-difficulty stats.
- Traditional wood-grain theme with smooth ~150 ms checker slides, dice tumble, and hit-to-bar animations. `prefers-reduced-motion` respected.
- Verified-fair dice: `crypto.getRandomValues` in production, seedable PRNG in tests, χ² uniformity test in CI-equivalent.
- Strict pure-modules architecture: `src/rules/`, `src/ai/`, `src/dice/`, `src/state/` are forbidden by ESLint from importing React, the DOM, or `localStorage`.
- **Tournament harness for engine development.** A headless match driver pits any two `AIStrategy` instances against each other with the full cube and Crawford logic. Run `npm run tournament` for a round-robin of the built-in tiers; use `--load <path>` to register an experimental engine without touching the app or persistence schema. The CLI emits an Elo-ranked Markdown report with 95% Wilson confidence intervals. See [`docs/extending-ai-engines.md`](./docs/extending-ai-engines.md).

(No screenshots are checked in; the SVG board has stable `data-testid` hooks that make headless capture easy if you want to add some.)

## Quickstart

**Prerequisites:** Node ≥ 18.19, npm ≥ 9.

```bash
git clone <repo>
cd gammon
npm install
npx playwright install --with-deps   # one-time: download browser binaries for e2e
npm run dev                          # http://localhost:5173
```

Run the test suite at any time:

```bash
npm test                  # unit + integration + component (Vitest)
npm run test:e2e          # desktop-chrome + ipad-safari Playwright profiles
npm run lint              # ESLint + Prettier check
npm run typecheck         # tsc --noEmit
npm run coverage          # Vitest with coverage gate (≥ 80% lines)
```

For per-task dev recipes (running a single e2e test, swapping themes, extending the rules engine), see [`docs/extending.md`](./docs/extending.md). For AI engine development specifically — both tournament-only experiments and new built-in tiers — see [`docs/extending-ai-engines.md`](./docs/extending-ai-engines.md).

### Tournament harness

```bash
npm run tournament                                # round-robin of all four built-ins, 100 matches/pairing
npm run tournament -- --smoke                     # quick sanity: 3 matches/pairing
npm run tournament -- --engines expert,expert-plus --matches 500
npm run tournament -- --load examples/strategies/random.ts \
  --engines random,beginner,expert-plus --matches 50
```

The harness emits a Markdown report (`docs/tournament-results-YYYY-MM-DD.md` by default) with Elo ratings, a win matrix with 95% CIs, and per-pairing detail. Latest results live alongside this README in `docs/`.

## Tech stack

- **TypeScript (strict)** — single language across UI and pure modules; strict mode enforces invariants the architecture leans on.
- **React 19** — app shell, settings, dialogs. Picked because the team is comfortable with it; nothing in the design hinges on React specifically (the rules engine and AI are framework-agnostic).
- **SVG board** rendered by React — crisp at any DPI, hit-testing on points and checkers is trivial, animations are CSS transforms on `<g>` elements.
- **Vite 5** — dev server and bundler. Fast HMR, minimal config.
- **Vitest 2** — unit, integration, and (with React Testing Library + jsdom) component tests. Same `vite.config.ts` plumbing as the dev server.
- **React Testing Library + @testing-library/user-event** — DOM-level component tests.
- **Playwright 1** — end-to-end on desktop Chrome and iPad-Safari emulation profiles.
- **ESLint 9 (flat config) + Prettier 3** — lint and format gate. Prettier covers Markdown too.
- **Husky + lint-staged** — pre-commit hook runs lint-staged formatting and `npm run typecheck`.

## Repository layout

```
src/
  rules/        pure rules engine — board, moves, turnPlay, bearOff, win, match, pipCount, notation
  ai/           Strategy pattern — beginner, intermediate, expert + shared heuristics
  dice/         RNG abstraction with a seeded test mode + roll helper
  state/        reducer, persistence, settings, stats — pure
  ui/           React components (Board, Controls, GameProvider, dialogs)
  themes/       traditional palette + colourblind-contrast utilities
tests/
  unit/         Vitest unit tests (single pure module)
  integration/  composition of multiple modules; persistence; dice fairness
  component/    React Testing Library component tests (DOM, no e2e)
  e2e/          Playwright end-to-end tests (desktop-chrome + ipad-safari)
  fixtures/     shared test helpers (curated positions, withRolledDice)
docs/
  architecture.md   — canonical reference for the whole codebase
  extending.md      — practical how-to walkthroughs
  decisions/        — ADR-0001 through ADR-0012 plus index
```

Pure modules (`src/rules/`, `src/ai/`, `src/dice/`, `src/state/`) must not import React, access the DOM, or touch `localStorage`. ESLint enforces this with `no-restricted-imports` and `no-restricted-globals` rules scoped to those folders. See [`docs/architecture.md`](./docs/architecture.md) for the full layer model.

## Documentation map

- [`PRD.md`](./PRD.md) — full product requirements (rules, difficulty, UI, persistence, accessibility, phasing).
- [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md) — Phase 1 broken into 11 sprints with deliverables and DoD.
- [`CLAUDE.md`](./CLAUDE.md) — load-bearing architectural invariants for future contributors / agents.
- [`docs/architecture.md`](./docs/architecture.md) — system overview, layer model, data flow, persistence model, AI strategy pattern, input pipeline, animation, test architecture.
- [`docs/extending.md`](./docs/extending.md) — how to add a new theme, rule variant, UI component, or e2e test.
- [`docs/extending-ai-engines.md`](./docs/extending-ai-engines.md) — dedicated guide for AI engines: the `AIStrategy` contract, tournament-only experiments via `npm run tournament -- --load`, and built-in difficulty tiers.
- [`docs/decisions/log.md`](./docs/decisions/log.md) — ADR index. Every ADR-NNNN file documents one non-trivial decision.
- Per-module READMEs at `src/rules/README.md`, `src/ai/README.md`, `src/dice/README.md`, `src/state/README.md`, `src/ui/README.md`, `src/themes/README.md`.

## License

TODO — license not yet chosen. Treat the code as all-rights-reserved until that's resolved.
