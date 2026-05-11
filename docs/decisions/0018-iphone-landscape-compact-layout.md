# ADR-0018 — iPhone-landscape compact layout

- **Date:** 2026-05-11
- **Status:** Accepted
- **Phase:** Phase 2 fit-and-finish

## Context

After the ADR-0016 header refactor and ADR-0017 PWA work, the user
tested Gammon on an iPhone (~844 × 390 px landscape, ~390 × 844
portrait). Two problems surfaced:

1. **Portrait is unusable.** The board's 3:2 landscape aspect ratio
   collapses to a postage stamp on a narrow portrait viewport, and the
   header strip (Roll/Done · Turn · Match · Pip · Status · Hamburger)
   wraps badly.
2. **Landscape almost works**, but the desktop-sized header eats too
   much of the ~390 px short axis, and the page scrolls because the
   board overflows the viewport once the header consumes its share.

PRD originally listed phones as out of scope, but the PWA goal of
"works on the device the user already has in their pocket" makes a
phone-size landscape variant a natural extension — provided we don't
contort the desktop/iPad layout to accommodate it.

## Decisions

### 1. Force landscape via a rotate-hint overlay (not orientation lock)

`window.screen.orientation.lock()` requires fullscreen and is not
supported on iOS Safari. The installed PWA already declares
`orientation: landscape` in the manifest, which prompts iOS to rotate
on launch from the Home Screen. For everyone else (in-browser, or
landed in portrait somehow), `RotateHint` renders a fixed full-screen
overlay asking the user to rotate.

Visibility is purely CSS-driven via
`@media (orientation: portrait) and (max-width: 500px)` — the overlay
is always in the DOM, so there's nothing to mount/unmount on a
viewport flip and the test surface stays stable.

### 2. Height-based breakpoint, not a UA sniff

The compact layout activates under `@media (max-height: 500px)` rather
than a User-Agent check or a width breakpoint. Reasons:

- The constraint that actually matters is vertical room — when the
  viewport is short, the header has to shrink so the board fits.
- Height-based queries naturally cover iPhones in landscape, narrow
  desktop windows the user has half-snapped, and any future short
  device, without us maintaining a device list.
- Width-based queries would either misfire on landscape iPad (which
  is wide and tall — no need for compact) or trigger on portrait
  phones, which are already shown the rotate hint.

### 3. Move scoreboard + pip count into the hamburger menu on phone

On a 390-px-tall viewport the header has to drop to ~40 px to leave
the board its 3:2 footprint. Roll/Done, Turn, Status, and the
hamburger trigger all need to stay in the header (game-critical or
chrome-critical). Scoreboard and PipCount don't — they're informational
and players check them between turns, not during them.

The `Scoreboard` and `PipCount` components are rendered **twice** in
the App tree: once inside the header (their original location, hidden
on phone via `display: none`), once inside the hamburger menu's
`gammon-menu-info` wrapper (hidden on desktop/iPad, shown on phone).

**Why two render sites instead of conditional move-on-resize:**
React would have to unmount and remount on every viewport flip,
which loses any local state, fights any in-flight transitions, and
is more invasive than letting CSS hide what's already there. The
duplicate-mount cost is trivial — both components are pure
state-readers — and the test surface is cleaner (each location has
its own `data-testid` chain via the `gammon-menu-info` parent).

### 4. Short-form turn label via a parallel DOM node

The compact header has room for "You" / "CPU" / "Over" but not "Your
turn" / "Computer's turn" / "Game over". Rather than swap the text
content based on viewport (which requires JS or matchMedia), the
`TurnIndicator` renders both labels — long with class
`gammon-turn-indicator-label-long`, short with class
`gammon-turn-indicator-label-short`. The same media query that
shrinks the header swaps which label is `display: none`.

The long label keeps `data-testid="side-to-move"` so existing tests
keep working unchanged. The short label is `aria-hidden="true"` to
avoid double-announcing to screen readers.

### 5. Switch to `100dvh` (with `100vh` fallback)

iOS Safari's "URL bar shrinks on scroll" behaviour means `100vh`
overflows the visible viewport while the bar is showing. `100dvh`
(dynamic viewport height) gives us the actual visible region. A
`100vh` fallback rule precedes it for older Safari.

This is a global change, not phone-specific, but only mattered after
phones came into scope.

### 6. Compact button + header sizing

Phone-only CSS variables: `--gammon-primary-button-w-phone: 80px`,
`--gammon-primary-button-h-phone: 36px`,
`--gammon-primary-strip-h-phone: 40px`,
`--gammon-turn-indicator-h-phone: 36px`. All meet the iOS 44 × 44 px
recommended touch target — Roll/Done dip to 80 × 36 because they're
the most-frequently-tapped buttons and 36 px tall is still comfortable
in landscape grip; the hamburger trigger stays at 44 px square.

## Consequences

**Pros**

- Phone landscape is now playable as a PWA, expanding the
  install-and-go surface beyond iPad.
- All compact-layout logic is CSS — no new state, no JS resize
  listeners, no React conditional rendering on viewport changes.
- Existing desktop / iPad layout unchanged. The new media queries
  are purely additive.
- Test surface scoped via Playwright's `iPhone 14 landscape` device
  profile and a new `iphone-landscape` project — desktop-chrome and
  ipad-safari `testIgnore` `iphone.spec.ts` so the iPhone-only
  assertions don't run elsewhere.

**Cons**

- Scoreboard/PipCount render twice on phone. Acceptable cost — they
  read state, no DOM-write side effects.
- Portrait is explicitly not supported. Users mid-rotation see the
  overlay briefly. This is intentional.
- Players using the (rare) split-screen iPad sidebar at < 500 px
  height will hit the compact layout. They can resize. Not worth
  more sophisticated detection.

## Alternatives considered

- **Single render site with React-side viewport detection.** Rejected:
  more code, re-renders on every resize, harder to test, no clear
  user-visible win over CSS visibility.
- **Hide the entire header on phone, surface everything in the
  hamburger.** Rejected: Roll/Done is the single most-frequent
  interaction; burying it behind a menu would slow every turn.
- **Width-based media query (`max-width: 500px`).** Rejected: misses
  the actual constraint (vertical room), breaks landscape iPad.
- **Native-orientation lock.** Not supported by iOS Safari outside
  fullscreen — the rotate-hint overlay is the universal fallback.
