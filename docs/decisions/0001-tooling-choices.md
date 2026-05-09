# ADR-0001: Sprint 1 tooling stack

- **Date:** 2026-05-09
- **Status:** Accepted
- **Sprint:** 1 (Infrastructure)

## Context

Phase 1 needs a static-SPA toolchain that works on desktop browsers and iPad
Safari, supports four test tiers (unit, integration, component, e2e),
enforces TypeScript strict mode, and can be installed and run on the local
Node 18.19.1 environment.

## Decision

| Concern                   | Choice                                                                                                                                                    |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build tool                | **Vite 5**                                                                                                                                                |
| Framework                 | **React 19**                                                                                                                                              |
| Language                  | **TypeScript** with strict mode + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`                                                               |
| Unit / integration runner | **Vitest 2** with v8 coverage, 80% line/branch/fn/stmt threshold                                                                                          |
| DOM / component testing   | **React Testing Library** + `@testing-library/jest-dom` + `jsdom`                                                                                         |
| End-to-end                | **Playwright** with `desktop-chrome` and `ipad-safari` (`iPad (gen 7)`) projects                                                                          |
| Lint                      | **ESLint 9 flat config** with `typescript-eslint`, `eslint-plugin-react`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y`, `eslint-config-prettier` |
| Format                    | **Prettier 3**                                                                                                                                            |
| Pre-commit                | **husky + lint-staged** running `lint-staged` then `npm run typecheck`                                                                                    |

### Rationale

- **Vite 5 (not 6).** Vite 6 requires Node 20+; the local environment is Node 18.19.1. Vite 5 supports the same React 19 + ESM workflow on Node 18.
- **React 19** is current and required by the PRD.
- **Vitest** shares Vite's transform pipeline (no separate Babel/Jest config), gives us coverage out of the box (`@vitest/coverage-v8`), and has fast watch mode.
- **Playwright** is the PRD-mandated e2e tool; the iPad Safari emulation profile is required for sprint 2's iOS-Safari pointer-event quirk hunt.
- **ESLint flat config (`eslint.config.js`)** is the supported config format on ESLint 9. Includes a `no-restricted-imports` and `no-restricted-globals` rule scoped to `src/{rules,ai,dice,state}/**` to enforce the "pure modules stay pure" architectural invariant from CLAUDE.md.
- **`eslint-plugin-jsx-a11y`** is enabled in Sprint 1 (per the plan, Sprint 10 audits a11y but lint catches issues incrementally).
- **husky pre-commit** runs `lint-staged` (ESLint + Prettier on staged files) plus `tsc --noEmit`. There is no CI in Phase 1, so pre-commit is the only automatic quality gate.

## Alternatives considered

- **Jest** instead of Vitest. Rejected: requires a parallel transform setup; Vitest's Vite-shared pipeline is simpler given Vite is mandated.
- **Cypress** instead of Playwright. Rejected: PRD §5.1 specifies Playwright; Playwright also has better cross-browser device emulation (iPad Safari).
- **ESLint legacy `.eslintrc`**. Rejected: ESLint 9 deprecates the legacy format.
- **`tsconfig` without `noUncheckedIndexedAccess` / `exactOptionalPropertyTypes`**. Kept these on because the rules engine will manipulate fixed-length board arrays; fail loudly early.

## Consequences

- All four test tiers run via a single `npm test` (Vitest) and `npm run test:e2e` (Playwright).
- Coverage gate is set at 80%; pure modules will be expected to clear ~95% by Sprint 6 (per IMPLEMENTATION_PLAN.md DoD).
- Pre-commit will block lint or typecheck regressions locally before they hit `master`.
- Switching to a different package manager later is cheap (only the `package.json`/`README.md`/`CLAUDE.md` reference the tool by name).

## Open follow-ups

- Sprint 1 has no CI; once a CI provider is chosen (Phase 2 or 3 of project hosting), wire `npm test`, `npm run test:e2e`, `npm run lint`, `npm run coverage` into the pipeline and add the χ² dice fairness sample run from Sprint 10.
