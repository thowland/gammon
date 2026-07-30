# Decision log

Running index of architectural decisions. Newest entries at the top.

| Date       | ID                                                                    | Title                                                                                            | Status   |
| ---------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------- |
| 2026-07-29 | [ADR-0028](./0028-top-level-error-boundary.md)                        | Top-level React error boundary — recoverable fallback + reset-saved-game escape hatch            | Accepted |
| 2026-07-29 | [ADR-0027](./0027-persistence-migrations.md)                          | Persistence migrations — forward-migration chain replaces discard-on-bump; v7→v8 first entry     | Accepted |
| 2026-06-07 | [ADR-0026](./0026-speed-play.md)                                      | Speed-play tap input mode — one tap commits left die; dice tap flips; on by default; schema v8   | Accepted |
| 2026-06-04 | [ADR-0025](./0025-expert-plus.md)                                     | `expert-plus` — 2-ply expectimax lookahead AI tier; richer evaluator; tuneable config module     | Accepted |
| 2026-05-29 | [ADR-0024](./0024-jacoby-na-under-match-model.md)                     | Jacoby rule — N/A under current match-only model; close PRD §3.10 / §6 line item                 | Accepted |
| 2026-05-29 | [ADR-0023](./0023-theme-system.md)                                    | Theme system — 4 palettes (Classic / High contrast / Modern / Dark), CSS-variable-driven         | Accepted |
| 2026-05-26 | [ADR-0022](./0022-sound-effects.md)                                   | Sound effects — Web Audio engine, synthesised placeholder WAV clips, pure trigger logic          | Accepted |
| 2026-05-25 | [ADR-0021](./0021-cube-ai-competence.md)                              | Doubling cube — slice 2: AI cube competence per difficulty (cubeWinChance + thresholds)          | Accepted |
| 2026-05-25 | [ADR-0020](./0020-doubling-cube-slice-1.md)                           | Doubling cube — slice 1: mechanics, UI, Crawford; schema v6→v7; AI auto-accepts                  | Accepted |
| 2026-05-22 | [ADR-0019](./0019-expert-ai-tightening.md)                            | Expert AI tightening — slip removed, key-point + back-checker heuristics, blotExposure -1.5      | Accepted |
| 2026-05-11 | [ADR-0018](./0018-iphone-landscape-compact-layout.md)                 | iPhone-landscape compact layout — height-based breakpoint, hamburger info group, rotate hint     | Accepted |
| 2026-05-10 | [ADR-0017](./0017-pwa-and-aws-static-hosting.md)                      | PWA + AWS static hosting (S3 + CloudFront + ACM + Route53), `npm run deploy`                     | Accepted |
| 2026-05-10 | [ADR-0016](./0016-full-width-board-and-header-status-strip.md)        | Full-width board, header status strip, modal move log                                            | Accepted |
| 2026-05-09 | [ADR-0015](./0015-checker-slide-animation-lifted-overlay.md)          | Checker slide animation — lifted-overlay architecture, slot-diff identity, slide bumped 600→400  | Accepted |
| 2026-05-09 | [ADR-0014](./0014-fit-and-finish-button-panel-and-dice-and-zindex.md) | Fit-and-finish — button-panel refactor, dice colour-coding, legal-target z-index overlay         | Accepted |
| 2026-05-09 | [ADR-0013](./0013-ai-move-pacing-and-preview.md)                      | AI move pacing — slide 150→350 ms, per-move 700 ms cycle (flash/slide/hold), preview cue context | Accepted |
| 2026-05-10 | [ADR-0012](./0012-accessibility-and-fairness.md)                      | Sprint 10 — keyboard nav, focus trap, colourblind verification, dice fairness sample size        | Accepted |
| 2026-05-09 | [ADR-0011](./0011-visual-polish-theme-and-animations.md)              | Sprint 9 visual polish — theme module shape, no animation library, system fonts, layout strategy | Accepted |
| 2026-05-09 | [ADR-0010](./0010-e2e-seed-via-init-script.md)                        | e2e seedState — write the seed via `addInitScript` to close the saveEffect race window           | Accepted |
| 2026-05-09 | [ADR-0009](./0009-supporting-ui.md)                                   | Supporting UI: notation, settings, stats, Show Moves, Resign, schema v5→v6                       | Accepted |
| 2026-05-09 | [ADR-0008](./0008-match-play.md)                                      | Match play, schema v4→v5, NewGame vs NewMatch, SetMatchTarget timing                             | Accepted |
| 2026-05-09 | [ADR-0007](./0007-ai-and-turn-lifecycle.md)                           | AI strategies, turn lifecycle (Done/Undo/Reset), schema v3→v4, AI-cannot-cheat structure         | Accepted |
| 2026-05-09 | [ADR-0006](./0006-bear-off-and-win.md)                                | Bear-off API placement, win classification, human-plays-white convention, schema v2→v3           | Accepted |
| 2026-05-09 | [ADR-0005](./0005-turn-play-search.md)                                | Turn-play search — algorithm, ordering filters, dedup, dance signalling, schema v1→v2            | Accepted |
| 2026-05-09 | [ADR-0004](./0004-rules-engine-conventions.md)                        | Rules engine conventions — direction, illegal-move surfacing, forced higher die                  | Accepted |
| 2026-05-09 | [ADR-0003](./0003-state-management.md)                                | State management — `useReducer` + Context                                                        | Accepted |
| 2026-05-09 | [ADR-0002](./0002-package-manager-npm.md)                             | Use npm as the package manager (not pnpm)                                                        | Accepted |
| 2026-05-09 | [ADR-0001](./0001-tooling-choices.md)                                 | Sprint 1 tooling stack (Vite, React 19, TS strict, Vitest, RTL, Playwright, ESLint flat)         | Accepted |
