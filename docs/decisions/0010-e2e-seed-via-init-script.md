# ADR-0010: e2e seedState — write the seed via `addInitScript`, not `setItem` + reload

- **Date:** 2026-05-09
- **Status:** Accepted
- **Sprint:** 8 stability follow-up

## Context

After Sprint 8 landed, the Playwright e2e suite was flaky on the
`ipad-safari` profile (webkit) only — desktop-chrome was clean. Across
ten consecutive `npm run test:e2e` runs we saw failures distributed
across many tests:

- `ai.spec.ts:142 Reset turn restores the start-of-turn state`
- `board.spec.ts:263 legal move is accepted and the board state updates`
- `board.spec.ts:309 closed-board dance immediately ends the turn`
- `match.spec.ts:209 match-length selector is disabled once the match has started`
- `sprint8.spec.ts:161 Move log entry appears after a committed turn`
- `ai.spec.ts:116 Undo button is disabled until an in-turn move has been made`
- ...others

The failures all looked similar: an action was attempted on a seeded
board, but the seeded state was not actually present — checkers were
back in the starting layout, dice were absent, the AI difficulty had
reverted to `intermediate` (the `initialGameState` default rather than
the `'beginner'` we seeded), and the move log read "No moves yet."
even though the test had dispatched move events. The Done button
stayed disabled because no dice were rolled.

In other words: the seed never reached the new page's `init()`.

## Diagnosis

Each `seedState` helper wrote the seeded `GameState` to
`localStorage` via `page.evaluate(setItem)` and then called
`page.reload()`. Instrumenting `GameProvider`'s `init()` and the
`saveGame` `useEffect` showed the failing-case timeline (one full
trace, abridged):

    [old page]
    log: INIT-CALL navType=reload                     <- beforeEach mount
    log: RENDER intermediate d
    log: -- TEST-AFTER-WAIT --                        <- waitForFunction returned
    log: SAVE-EFFECT ... intermediate 0               <- save fired *after* the wait
    log: -- TEST-AFTER-SETITEM --                     <- our setItem(seed) returned
    log: BEFORE-UNLOAD
    log: PAGE-HIDE persisted=false
    [new page]
    log: PAGE-SHOW persisted=false
    log: INIT-CALL navType=reload
    log: RENDER intermediate d                        <- !!! init returned default, NOT seed
    log: SAVE-EFFECT ... intermediate 0               <- and overwrote storage
    log: -- TEST-AFTER-RELOAD --

Two things matter:

1. The provider's mount-side `saveGame` effect can fire **after**
   `seedState`'s `waitForFunction(storage !== null)` returned — the
   wait gate observes the in-memory localStorage state but the React
   effect dispatch still has work to do. Under parallel-worker load on
   webkit the gap between "storage shows initialState" and
   "saveEffect actually fires again" widened enough that our `setItem`
   lands inside the gap and gets clobbered.

2. Worse, the same race window can re-open during page teardown:
   webkit can run a final pass of pending React work before unload,
   and that pass re-saves `initialGameState` over our seed. The new
   page then loads cleanly — but reads back the overwritten,
   non-seed value.

The `setItem` + `reload` pattern is structurally racy: the test
writes to the very key the production code is also writing to,
during a window where the production code might write again. The
existing `waitForFunction` gate narrowed the window but didn't
close it — and Sprint 8's larger `GameState` (more fields,
`previousDice`, `turnMoves`, `turnHits`, `moveLog`, `stats`,
`settings`) makes each save longer and the window wider.

## Decision

Replace the `setItem` + `reload` pattern with a `BrowserContext`
init-script:

    await page.context().addInitScript(({ key, value, gate }) => {
      if (!window.sessionStorage.getItem(gate)) {
        window.localStorage.setItem(key, value);
        window.sessionStorage.setItem(gate, '1');
      }
    }, { key: STORAGE_KEY, value: blob, gate: seedToken });
    await page.goto('/');

Properties:

- `addInitScript` runs in the page **before** any of the app's
  scripts execute on the next navigation. The seed is in
  `localStorage` by the time `GameProvider`'s synchronous
  `useReducer(_, undefined, init)` initializer runs `init()` →
  `loadGame()`. There is no race window left.

- The `sessionStorage` gate (a per-test random token) makes the
  script idempotent: it writes the seed exactly once per test, on
  the first navigation after `seedState` was called. Subsequent
  reloads in the same test (the persistence-across-reload tests
  use one) preserve the live state instead of re-seeding.

- The script writes nothing on tests that don't call `seedState`,
  and the script itself is only registered by tests that do.

This fix is **test-only**. Production behaviour is unchanged: the
provider still loads from `localStorage` on mount and saves on every
state change. The "AI cannot cheat" invariant (ADR-0007), schema
versioning (ADR-0006/0007/0008/0009), and pure-module rules are
untouched.

### Other options considered

- **Production: gate the saveEffect on a "loaded from storage" ref.**
  Skip the very first save when `init()` produced a value loaded
  from storage. This would make the saveEffect's first fire a
  no-op when the in-memory state was already in storage. Closes
  the same race in production but adds a stateful flag to a hot
  path; declined as more invasive than necessary for a test-only
  symptom.
- **Test: poll-and-rewrite the seed until it sticks.** Effective,
  but unbounded; if the saveEffect happens to re-fire after the
  poll, the test still races. Declined.
- **Test: `page.reload()` → cache-busting `goto('/?nocache=...')`**
  to bypass back-forward cache. We instrumented `pageshow.persisted`
  and confirmed BFCache was **not** the cause — the second mount
  was a full reload with `event.persisted=false`. Declined.
- **Playwright `retries: 1`.** Hides the bug rather than fixes it.
  Declined per the brief.
- **Disable the `ipad-safari` profile.** Forbidden by `CLAUDE.md`
  (iPad support is mandatory). Declined.

## Consequences

- All four `seedState` helpers
  (`tests/e2e/{ai,board,match,sprint8}.spec.ts`) now use
  `addInitScript`. Each helper carries a comment pointing to this
  ADR.
- The previous `waitForFunction(storage !== null)` gate is removed
  (the init-script pattern doesn't need it).
- `Playwright.config.ts` is unchanged — `retries: 0` in dev, the CI
  default of 2 untouched.
- 10 consecutive `npm run test:e2e` runs now pass on the
  `ipad-safari` profile under default parallel workers (2). Prior
  runs failed in roughly 30–40% of attempts (different test each
  time).
- No coverage change (test-only edits to existing helpers; coverage
  metric measures unit/component/integration tests, not e2e).

## Why we didn't change production

The race only occurs when an external process writes to the same
`localStorage` key the app is using as backing store. In Phase 1
the app is the only writer in production — there is no
multi-tab sync, no background service worker, no backend pushing
state. The race is a test-environment artefact, and the right
place to fix a test-environment artefact is the test code.

If a future phase adds another writer to `gammon:gameState` (e.g.,
cross-device sync, Phase 3) we will need the production fix
suggested in "Other options considered". When that happens, this
ADR records the design we'd start from.
