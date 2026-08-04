<h1 align="center">Gammon</h1>

<p align="center">
  A polished, single-player <strong>backgammon</strong> game for the browser — you
  versus a non-cheating computer opponent of selectable strength.<br />
  Ships as a static SPA with no backend, no accounts, and no network dependency once loaded.
</p>

<p align="center">
  <a href="https://github.com/thowland/gammon/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/thowland/gammon/actions/workflows/ci.yml/badge.svg" /></a>
  <a href="./LICENSE"><img alt="License: GPL-3.0-or-later" src="https://img.shields.io/badge/license-GPL--3.0--or--later-blue.svg" /></a>
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-3178C6.svg?logo=typescript&logoColor=white" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB.svg?logo=react&logoColor=black" />
  <img alt="Vite 5" src="https://img.shields.io/badge/Vite-5-646CFF.svg?logo=vite&logoColor=white" />
  <img alt="PWA installable" src="https://img.shields.io/badge/PWA-installable-5A0FC8.svg" />
</p>

<p align="center">
  <img src="docs/screenshots/theme-traditional.png" width="820"
       alt="Gammon board mid-game in the Classic wood-grain theme, dice showing 6 and 3" />
</p>

Gammon is for players who already know the game and want a clean, honest opponent
of adjustable difficulty. The full standard rules are enforced — hitting, bar
entry, the closed-board dance, must-use-max-dice, forced-higher-die, the doubling
cube with Crawford, and gammon / backgammon scoring with overshoot bear-off. The
board renders in crisp SVG with smooth animations, takes mouse, touch, and keyboard
input, and saves your match to `localStorage` between sessions.

## Highlights

- **Four AI difficulty tiers** — Beginner, Intermediate, Expert, and a 2-ply
  expectimax **Expert+** — behind a common `AIStrategy` interface. The AI is
  _structurally_ unable to cheat: it only ever chooses from moves the rules engine
  already enumerated, and never sees future dice.
- **Complete rules engine** — legal-move generation, hitting, bar re-entry, dance
  forfeit, must-use-max-dice, forced-higher-die, bear-off with overshoot, and
  gammon / backgammon classification. Pure and exhaustively tested.
- **Doubling cube** (opt-in) with Crawford / post-Crawford handling and
  per-difficulty AI cube competence. Match play to a configurable target (default
  7), with gammon (×2), backgammon (×3), and the cube multiplier folded in.
- **Four input styles** — click-to-move, drag-and-drop, one-tap **speed play**, and
  full keyboard navigation, all sharing one selection state machine. Pointer events
  only (no HTML5 drag-and-drop, which is broken on iOS Safari).
- **Four themes** — Classic, High contrast, Modern, Dark — plus sound effects
  (off by default), a **Show Moves** overlay, pip count, a move log in standard
  notation, per-difficulty stats, and a rules-help screen.
- **Save / resume** via schema-versioned `localStorage`, written after every
  committed turn, with a forward-migration path so updates don't wipe your match.
- **Installable PWA** with an offline shell.
- **Verified-fair dice** — `crypto.getRandomValues` in production, a seedable PRNG
  for tests, and a χ² uniformity test in the suite.
- **Tournament harness** for AI development — a headless engine-vs-engine driver
  that ranks any set of strategies by Elo with full match play.

## Themes

Four themes, each a palette of CSS variables applied at runtime. Switch in
Settings; the choice persists with your game.

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/theme-traditional.png" alt="Classic theme" /><br />
      <em>Classic</em> — walnut &amp; maple wood grain
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/theme-dark.png" alt="Dark theme" /><br />
      <em>Dark</em> — charcoal &amp; slate
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/theme-modern.png" alt="Modern theme" /><br />
      <em>Modern</em> — crisp blue &amp; white
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/theme-high-contrast.png" alt="High-contrast theme" /><br />
      <em>High contrast</em> — accessibility-first black &amp; white
    </td>
  </tr>
</table>

## Quickstart

**Prerequisites:** Node ≥ 18.19, npm ≥ 9.

```bash
git clone https://github.com/thowland/gammon.git
cd gammon
npm install
npm run dev                          # http://localhost:5173
```

To run the end-to-end tests you also need the Playwright browsers once:

```bash
npx playwright install --with-deps   # Chromium + WebKit
```

Everyday commands:

```bash
npm test                  # unit + integration + component (Vitest)
npm run test:e2e          # Playwright: desktop-chrome, ipad-safari, iphone-landscape
npm run lint              # ESLint + Prettier check
npm run typecheck         # tsc --noEmit
npm run coverage          # Vitest with coverage gate (≥ 80% lines, ≥ 95% pure modules)
npm run build             # production build (static assets in dist/)
```

For per-task recipes (adding a theme, a rule variant, a UI component, or an e2e
test) see [`docs/extending.md`](./docs/extending.md).

## The computer opponent

Each difficulty is its own class implementing the `AIStrategy` interface; shared
evaluation primitives live in `src/ai/heuristics.ts`. Engines are looked up through
a small registry, so new ones drop in without touching the app or the persistence
schema.

| Tier             | Approach                                                                                                                                                             |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Beginner**     | Samples from the top half of ranked plays with heavy randomisation; ignores blot exposure, so it often leaves checkers hanging.                                      |
| **Intermediate** | Full positional heuristic (pip count, blot exposure, point-making, race vs. contact); plays the best move ~70% of the time, #2–#3 otherwise.                         |
| **Expert**       | Deterministically plays the top-ranked move under extended positional weights (key points, back-checker penalty, home-board emphasis), with tighter cube thresholds. |
| **Expert+**      | 2-ply expectimax with a richer evaluator (containment, builders, Keith effective pip count, closeout proximity). Wins ~65% head-to-head vs. Expert.                  |

### Tournament harness

```bash
npm run tournament                                # round-robin of all four tiers
npm run tournament -- --smoke                     # quick sanity: 3 matches/pairing
npm run tournament -- --engines expert,expert-plus --matches 500
npm run tournament -- --load examples/strategies/random.ts \
  --engines random,beginner,expert-plus --matches 50
```

The harness emits a Markdown report with Elo ratings, a win matrix with 95% Wilson
confidence intervals, and per-pairing detail. `--load` registers an external
strategy file with zero changes to the app. See
[`docs/extending-ai-engines.md`](./docs/extending-ai-engines.md).

## Tech stack

- **TypeScript (strict)** across UI and the pure core.
- **React 19** for the app shell, settings, and dialogs. The rules engine and AI
  are framework-agnostic — nothing in the design hinges on React.
- **SVG board** rendered by React — crisp at any DPI, trivial hit-testing,
  animations as CSS transforms.
- **Vite 5** dev server and bundler; **vite-plugin-pwa** for the installable
  offline shell.
- **Vitest 2** + **React Testing Library** for unit / integration / component
  tests; **Playwright 1** for e2e on desktop-chrome, ipad-safari, and
  iphone-landscape profiles.
- **ESLint 9 (flat config) + Prettier 3**; **Husky + lint-staged** pre-commit.

## Architecture in one paragraph

The codebase is split into a **pure core** (`src/rules/`, `src/ai/`, `src/dice/`,
`src/state/` — no DOM, no React, no `localStorage`, enforced by ESLint) and a
**UI layer** (`src/ui/`) that renders it. Game state is a single reducer; the RNG
is injected, so every transition is deterministic under test. AI strategies reach
the rules engine only through its public API — the "AI cannot cheat" guarantee is
structural, not a matter of discipline. See
[`docs/architecture.md`](./docs/architecture.md) for the full layer model, data
flow, persistence model, input pipeline, and test architecture.

## Repository layout

```
src/
  rules/        pure rules engine — board, moves, turnPlay, bearOff, win, match, pipCount, notation
  ai/           Strategy pattern — beginner, intermediate, expert, expert-plus + heuristics, registry, tournament
  dice/         RNG abstraction with a seeded test mode + roll helper
  state/        reducer, persistence (+ migrations), settings, stats — pure
  ui/           React components (Board, Controls, GameProvider, dialogs, ErrorBoundary, theme + sound hooks)
  themes/       four palettes (traditional / high-contrast / modern / dark) + CSS-variable plumbing
tests/
  unit/         Vitest unit tests (single pure module)
  integration/  composition of modules; persistence; dice fairness; AI strength
  component/    React Testing Library component tests (DOM, no e2e)
  e2e/          Playwright end-to-end (desktop-chrome + ipad-safari + iphone-landscape)
  fixtures/     shared test helpers (curated positions, withRolledDice)
docs/
  architecture.md        canonical reference for the whole codebase
  extending.md           practical how-to walkthroughs
  extending-ai-engines.md AI engine development guide
  decisions/             ADR-0001 … ADR-0028 plus the index
  screenshots/           the theme images above
```

## Documentation

- [`CHANGELOG.md`](./CHANGELOG.md) — notable changes by milestone.
- [`docs/architecture.md`](./docs/architecture.md) — system overview, layer model,
  data flow, persistence, AI strategy pattern, input pipeline, test architecture.
- [`docs/extending.md`](./docs/extending.md) — add a theme, rule variant, UI
  component, or e2e test; how to bump the persistence schema (with migrations).
- [`docs/extending-ai-engines.md`](./docs/extending-ai-engines.md) — the
  `AIStrategy` contract, tournament-only experiments, and the built-in tiers.
- [`docs/decisions/log.md`](./docs/decisions/log.md) — ADR index; every
  `ADR-NNNN` file documents one non-trivial decision.
- [`PRD.md`](./PRD.md) and [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md) —
  the original product requirements and Phase 1 sprint plan (historical).
- [`CLAUDE.md`](./CLAUDE.md) — load-bearing architectural invariants for
  contributors.
- Per-module READMEs under `src/*/README.md`.

## License

Copyright © 2026 Tim Howland.

Gammon is free software: you can redistribute it and/or modify it under the
terms of the **[GNU General Public License](./LICENSE)** as published by the
Free Software Foundation, either version 3 of the License, or (at your option)
any later version.

It is distributed in the hope that it will be useful, but **without any
warranty** — without even the implied warranty of merchantability or fitness
for a particular purpose. See the [GNU General Public License](./LICENSE) for
details.

Because the GPL is a copyleft licence, anything you distribute that is derived
from this code must itself be released under the GPL v3 or later. If you deploy
a modified version as a hosted service, note that the GPL — unlike the AGPL —
does not by itself oblige you to publish those modifications to your users.
