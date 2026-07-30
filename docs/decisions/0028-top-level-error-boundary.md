# ADR-0028 — Top-level React error boundary

- Status: Accepted
- Date: 2026-07-29

## Context

The app mounted `<App />` directly under `<StrictMode>` with no error
boundary. In React, an uncaught error thrown during render or in a
lifecycle method unmounts the **entire** component tree. For a static,
no-backend SPA that means the user is left staring at a blank white page
with no indication of what happened and no way to recover short of
manually clearing site data.

The failure mode we most want to guard against is a _reproducible_
crash-on-load. The likeliest cause is a persisted save that passes the
structural gate in `persistence.ts` but violates a deeper invariant that
the reducer or a component relies on. Without an escape hatch, such a
save would crash the app on every subsequent visit — a soft-bricked
install.

## Decision

Add a class-based `ErrorBoundary` (`src/ui/ErrorBoundary.tsx`) and wrap
`<App />` with it in `main.tsx`.

- `getDerivedStateFromError` flips the boundary into a fallback state;
  `componentDidCatch` logs the error + component stack to the console
  (the only diagnostics sink available in a no-backend app).
- The fallback is a `role="alert"` panel with two actions:
  - **Reload** — `location.reload()`; enough for a transient crash.
  - **Reset saved game & reload** — invokes an injected `onResetSave`
    callback (wired in `main.tsx` to `clearSavedGame(localStorage)`)
    and then reloads. This is the recovery path for a bad-save crash
    loop.
- `onResetSave` is **injected**, not imported, so the component stays
  decoupled from the storage wiring and is trivial to unit-test. When
  omitted, the reset affordance is hidden.
- Fallback styles are **inline and theme-agnostic** so the panel renders
  correctly even when the crash originates in the styling/theming layer.

### Alternatives considered

- **No boundary (status quo).** Rejected — blank-page-on-crash is not
  acceptable for a release.
- **Import `persistence` directly inside the boundary.** Works, but
  couples a generic UI component to the storage layer and makes the
  reset path harder to test in isolation. Injection is cleaner.
- **Auto-clear the save on any caught error.** Too aggressive — a
  transient render glitch would silently destroy a valid match. We put
  the destructive action behind an explicit button instead.

## Consequences

- A render/lifecycle crash now degrades to a recoverable panel instead of
  a blank page, and a bad-save crash loop is escapable without dev tools.
- The boundary catches render/lifecycle errors only — not errors inside
  event handlers, timers, or promises (React boundaries never do). Those
  paths continue to rely on their own local `try/catch` (e.g. the AI
  driver's timer cleanup, `saveGame`'s quota guard).
- Component tests cover the pass-through, the fallback, the hidden reset
  button when `onResetSave` is absent, and the reset click path.
