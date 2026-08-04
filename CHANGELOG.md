# Changelog

All notable changes to Gammon are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

Gammon auto-increments its patch version on **every** commit (see
[`CLAUDE.md` § Versioning](./CLAUDE.md#versioning)), so the headings below
mark meaningful milestones rather than every published patch number.

## [Unreleased] — release hardening

Hardening pass ahead of the first public release. No gameplay changes.

### Added

- **GPL-3.0-or-later license** — `LICENSE` file (the verbatim FSF text), the
  `license` field in `package.json`, a README notice, and a short licence line
  in the About dialog. The project is the work of a single copyright holder, so
  no contributor relicensing consent was required.
- **Top-level error boundary** with a recoverable fallback (Reload / Reset
  saved game) so a render crash — or a bad persisted save — no longer
  white-screens the app. ([ADR-0028](./docs/decisions/0028-top-level-error-boundary.md))
- **Persistence migrations** — a forward-migration chain so a schema bump
  upgrades an in-progress match instead of discarding it. First entry:
  v7 → v8. ([ADR-0027](./docs/decisions/0027-persistence-migrations.md))
- **Continuous integration** — GitHub Actions workflow running lint,
  typecheck, unit/integration/component tests, a production build, and the
  Playwright e2e suite (Chromium + WebKit).
- **README screenshots** of all four themes, plus a `CHANGELOG`.

### Changed

- **Reducer robustness** — an exhaustiveness `default` branch makes a
  malformed action a safe no-op instead of returning `undefined`; a
  per-key `SetSetting` discriminated union enforces key/value correlation
  at compile time; a shared `finishGame` helper removes the duplicated
  game-finish fold; the module header was trimmed to a concise description.
- **AI turn driver** — a bounded, self-healing watchdog recovers a stalled
  AI turn (a dropped dispatch, a non-advancing transition) instead of
  hanging, capped so a truly wedged state logs and stops rather than spins.

## Phase 3 — in progress (from 2026-06-04)

First Phase 3 slices. See [PRD Appendix C](./PRD.md).

### Added

- **`expert-plus` AI tier** — 2-ply expectimax with a richer evaluator
  (containment, builders, Keith effective pip count, closeout proximity)
  and a tuneable-constants module. Wins ~65% head-to-head vs. Expert.
  ([ADR-0025](./docs/decisions/0025-expert-plus.md))
- **Tournament harness** — a headless engine-vs-engine match driver and
  `npm run tournament` CLI that measure relative strength with full match
  play (cube + Crawford). External engines load via `--load` with zero app
  changes. Latest: `expert-plus` 1745 Elo, `intermediate` 1548, `expert`
  1497, `beginner` 1210.
- **Speed-play tap input** — one tap commits a single-die move using the
  next die; tap the dice to flip which die is next. On by default.
  Schema v8. ([ADR-0026](./docs/decisions/0026-speed-play.md))
- **About dialog** and in-app version display; auto-bump pre-commit hook.

## Phase 2 — complete (2026-05-29)

All PRD §6 items closed. See [PRD Appendix B](./PRD.md).

### Added

- **Doubling cube** — opt-in (off by default), with Crawford / post-Crawford
  handling. The cube glyph itself is the Double affordance.
  ([ADR-0020](./docs/decisions/0020-doubling-cube-slice-1.md))
- **AI cube competence** per difficulty via a `cubeWinChance` proxy and
  per-strategy take/offer thresholds.
  ([ADR-0021](./docs/decisions/0021-cube-ai-competence.md))
- **Sound effects** — Web Audio engine with synthesised placeholder clips,
  a mute toggle, off by default. ([ADR-0022](./docs/decisions/0022-sound-effects.md))
- **Theme system** — four themes (Classic / High contrast / Modern / Dark)
  driven by CSS variables. ([ADR-0023](./docs/decisions/0023-theme-system.md))
- Settings-panel polish: destructive-action confirmation, helper text,
  theme-aware modals, 44 px minimum touch targets, full ARIA wiring.

## Phase 1 — complete (2026-05)

Initial release of the full game across 11 sprints. See
[`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md) and
[`PRD.md`](./PRD.md) §7.

### Added

- **Rules engine** — legal-move generation, hitting, bar entry, the
  closed-board dance, must-use-max-dice, forced-higher-die, bear-off with
  overshoot, and gammon / backgammon classification. Pure and exhaustively
  tested.
- **Three AI difficulty tiers** — Beginner, Intermediate, Expert behind a
  common `AIStrategy` interface, structurally unable to cheat.
- **Three input modalities** — click-to-move, drag-and-drop, and full
  keyboard navigation, sharing one selection state machine (pointer events
  only; no HTML5 drag-and-drop).
- **Match play** to a configurable target (default 7), a **Show Moves**
  overlay, pip count, move log in standard notation, per-difficulty stats,
  scoreboard, settings, rules help, and resign-with-confirmation.
- **Save / resume** via schema-versioned `localStorage`, written after
  every committed turn.
- **Traditional theme** with SVG board, checker-slide / dice-tumble /
  hit-to-bar animations, and `prefers-reduced-motion` support.
- **Verified-fair dice** — `crypto.getRandomValues` in production, a
  seedable PRNG for tests, and a χ² uniformity test in the suite.
- **Installable PWA** with an offline shell.
