# Gammon

A web-based, single-player backgammon game. Human vs. computer, three difficulty levels, ships as a static SPA with no backend, runs on desktop browsers and iPad. See [`PRD.md`](./PRD.md) for the full product spec and [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md) for the sprint plan.

This repo is currently at **Sprint 1 — Infrastructure**: project skeleton with all four test tiers wired and proven by trivial smoke tests.

## Stack

- **Vite 5** + **React 19** + **TypeScript** (strict)
- **Vitest** (unit, integration, component) + **React Testing Library** + **jsdom**
- **Playwright** (e2e — desktop Chrome and iPad-Safari emulation)
- **ESLint 9** flat config + **Prettier** + **husky** pre-commit (lint-staged + typecheck)

## Prerequisites

- Node **>= 18.19**
- npm **>= 9**

## Setup

```bash
npm install
npx playwright install --with-deps
```

`npx playwright install` downloads the browser binaries the e2e tests need; it only needs to run once per machine.

## Dev commands

| Command                 | Description                                                                      |
| ----------------------- | -------------------------------------------------------------------------------- |
| `npm run dev`           | Start the Vite dev server (default `http://localhost:5173`).                     |
| `npm run build`         | Production build (`tsc -b && vite build`).                                       |
| `npm run preview`       | Serve the production build locally (used by Playwright).                         |
| `npm test`              | Run all Vitest tests (unit + integration + component).                           |
| `npm run test:watch`    | Vitest in watch mode.                                                            |
| `npm test -- <pattern>` | Run a subset of Vitest tests.                                                    |
| `npm run test:e2e`      | Run Playwright e2e tests (both desktop and iPad profiles).                       |
| `npm run coverage`      | Run Vitest with coverage; gate at 80% lines / branches / functions / statements. |
| `npm run lint`          | ESLint + Prettier check.                                                         |
| `npm run lint:fix`      | ESLint + Prettier auto-fix.                                                      |
| `npm run typecheck`     | `tsc --noEmit`.                                                                  |

## Repo layout

```
src/
  rules/        pure rules engine — no DOM, no React, no localStorage (Sprint 2+)
  ai/           AI strategies behind a common interface (Sprint 6)
  dice/         dice + RNG abstraction (Sprint 2)
  state/        app-level state management (Sprint 2)
  ui/           React components
  themes/       visual themes (Sprint 9)
  App.tsx
  main.tsx
tests/
  unit/         Vitest unit tests (single pure module)
  integration/  Vitest integration tests (multiple modules composed)
  component/    React Testing Library component tests
  e2e/          Playwright end-to-end tests
docs/
  decisions/    architectural decision records (ADRs)
```

`src/rules/`, `src/ai/`, `src/dice/`, and `src/state/` are **pure** — they are forbidden from importing React or accessing the DOM / `localStorage`. ESLint enforces this with `no-restricted-imports` and `no-restricted-globals` rules scoped to those folders.

## Decision log

Architectural decisions are recorded under [`docs/decisions/`](./docs/decisions/log.md).
