# ADR-0002: Use npm as the package manager (not pnpm)

- **Date:** 2026-05-09
- **Status:** Accepted
- **Sprint:** 1 (Infrastructure)

## Context

The PRD/IMPLEMENTATION_PLAN/CLAUDE.md examples reference `pnpm` for canonical
commands. The local environment is:

- Node **18.19.1**
- npm **9.2.0**
- `corepack` is **not installed** on this VM
- Global package install to `/usr/local` requires root and was rejected by the OS sandbox
- pnpm 10/11 require Node 20+ / 22+; pnpm 9 (the highest Node-18-compatible major) installs into a user-local prefix only with PATH gymnastics

The Sprint 1 brief explicitly enumerated three options: corepack-enable pnpm
(preferred), use npm and update doc references, or install pnpm globally.

## Decision

Use **npm** as the package manager for the project. Update `package.json`
scripts and the README to use `npm` commands. `PRD.md`, `IMPLEMENTATION_PLAN.md`,
and `CLAUDE.md` still mention `pnpm` examples, which are now slightly stale —
the equivalents are obvious (`pnpm test` → `npm test`, `pnpm run X` → `npm run X`,
`pnpm install` → `npm install`). Sprint 11 (Documentation) is the right place to
update those, or sooner if a future sprint touches them anyway.

## Alternatives considered

1. **`corepack enable && corepack prepare pnpm@latest --activate`** — preferred
   per the brief. **Rejected**: corepack is not installed in this environment
   and installing it requires root access we don't have.
2. **`npm install -g pnpm`** — **rejected**: requires write to `/usr/local`,
   blocked by the sandbox. A user-local prefix install of `pnpm@9` works
   (verified) but requires every contributor to set `PATH` manually, which is
   noisier than just using npm.
3. **Install pnpm via a tarball checked into the repo** — **rejected**: weird
   and unnecessary; npm works fine.

## Consequences

- Lockfile is `package-lock.json` (npm) rather than `pnpm-lock.yaml`.
- Disk usage and install time are slightly higher than with pnpm; acceptable
  for a project of this size.
- A single `npm install` warning about `eslint-visitor-keys@5.0.1` requiring
  Node 20 is currently emitted; the package still works on Node 18 in
  practice. If it ever breaks, pin to an older `typescript-eslint`.
- If we move CI to a Node-20+ runner later, switching back to pnpm is a
  ~15-minute change (delete `package-lock.json`, `pnpm import`, update scripts
  and docs). Logged here for that day.
- The PRD/plan/CLAUDE.md still reference `pnpm` in places. Until Sprint 11 we
  treat that as a known-stale convention and not a bug.
