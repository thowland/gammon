# `src/ui/` — React components

Every React component lives here. The pure layers (`rules/`, `ai/`, `dice/`, `state/`) reach into the UI never; the UI reaches into them through the `GameProvider`.

## Invariants

- **Components consume state via `useGameState()` and dispatch via `useGameDispatch()`.** Both come from `GameProvider.tsx`. Don't read `localStorage` from a component — the provider handles persistence.
- **Pointer events only.** No native HTML5 drag-and-drop (broken on iOS Safari). `Board.tsx`'s pointerdown/move/up handlers are the canonical input pipeline.
- **Keyboard handled separately at the component level.** Each interactive position is a focusable `<rect>` with `tabIndex={0}` and an `aria-label`. Enter/Space selects, Escape cancels, Arrow keys move focus along the row.

## File overview

| File                    | Role                                                                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GameProvider.tsx`      | The React context that owns the reducer, wires it to `localStorage`, and runs the AI turn driver.                                                            |
| `Board.tsx`             | The single SVG board. Owns the pointer-event state machine and renders all checkers, points, bar, off-tray, dice, and (when enabled) the Show Moves overlay. |
| `BoardDefs.tsx`         | SVG `<defs>` block (gradients, filters, clip paths).                                                                                                         |
| `Point.tsx`             | One numbered point — triangle inlay + label + focus ring.                                                                                                    |
| `Checker.tsx`           | One stacked checker. CSS transition on `transform` for the slide animation.                                                                                  |
| `CheckersLayer.tsx`     | Flat overlay group rendering every checker disc with stable identity so moves interpolate as a slide (ADR-0015).                                             |
| `checkerSlots.ts`       | Derives stable per-checker slot identities from the position-count board model (ADR-0015).                                                                   |
| `StackCountLabels.tsx`  | Overflow-count labels for visually capped checker columns (ADR-0015).                                                                                        |
| `Bar.tsx`               | The bar dividing the two halves; renders bar checkers per side.                                                                                              |
| `OffTray.tsx`           | The bear-off tray on each side of the board.                                                                                                                 |
| `DiceTray.tsx`          | The dice display. Tumble animation on roll.                                                                                                                  |
| `Cube.tsx`              | The doubling-cube glyph on the bar — value + owner; the glyph is itself the Double affordance (ADR-0020).                                                    |
| `ShowMovesOverlay.tsx`  | The arrow overlay rendered above the board when Show Moves is on.                                                                                            |
| `Controls.tsx`          | Roll / Done / Undo / Reset Turn / Show Moves / Resign / Settings / Help buttons.                                                                             |
| `PrimaryActions.tsx`    | The prominent Roll and Done buttons in their own strip above the board (ADR-0014).                                                                           |
| `TurnIndicator.tsx`     | The whose-turn banner at the top of the right column (ADR-0014).                                                                                             |
| `StatusMessage.tsx`     | The info / warn / error status line prompting the player's next action.                                                                                      |
| `HamburgerMenu.tsx`     | The overflow menu (Undo last die, About, and other less-frequent actions).                                                                                   |
| `Scoreboard.tsx`        | Match score and target.                                                                                                                                      |
| `PipCount.tsx`          | Per-side pip count, hidden when `settings.pipCountVisible` is false.                                                                                         |
| `MoveLog.tsx`           | The collapsible side panel listing committed turns in standard notation.                                                                                     |
| `MoveLogDialog.tsx`     | The move log presented as a modal dialog.                                                                                                                    |
| `SettingsPanel.tsx`     | The settings dialog (difficulty, match length, theme picker, cube/sound/speed-play toggles, stats, Reset Stats button).                                      |
| `RulesHelp.tsx`         | The `?` help dialog with rules summary.                                                                                                                      |
| `DoubleOfferDialog.tsx` | The Take / Drop dialog shown when a double is offered (ADR-0020).                                                                                            |
| `ResignDialog.tsx`      | The resign confirmation dialog.                                                                                                                              |
| `ResetStatsDialog.tsx`  | The destructive Reset Stats confirmation dialog.                                                                                                             |
| `AboutDialog.tsx`       | The About dialog (app version + credits), reached from the hamburger menu.                                                                                   |
| `GameOverPanel.tsx`     | The end-of-game / end-of-match overlay with "New Game" / "New Match".                                                                                        |
| `RotateHint.tsx`        | Full-screen "rotate your phone" overlay for narrow portrait viewports (ADR-0018).                                                                            |
| `ErrorBoundary.tsx`     | Top-level React error boundary that renders a recoverable fallback instead of a blank page.                                                                  |
| `AIPreviewContext.tsx`  | Ephemeral context for the AI move-preview cue (source flash / destination hold), kept out of the persisted reducer (ADR-0013).                               |
| `useFocusTrap.ts`       | A hook used by every modal dialog to trap Tab focus inside the dialog.                                                                                       |
| `useSoundEffects.ts`    | Hook wiring the Web Audio engine to reducer state transitions (ADR-0022); respects the mute toggle.                                                          |
| `useThemeEffect.ts`     | Applies the active theme's CSS variables to `<html>` and sets `data-theme` (ADR-0023).                                                                       |
| `layout.ts`             | SVG layout constants (board width, point width, checker radius, etc.).                                                                                       |

## Conventions

- **`data-testid`** is used pervasively for component and e2e tests. Outermost wrapper of each component carries a kebab-case test id matching the component name (`pip-count`, `move-log`, etc.). Each numbered point is `point-N`; bar/off are `point-bar-{side}` / `point-off-{side}`.
- **Styling.** Single global stylesheet at `src/styles.css`. Theming flows through `useThemeEffect`, which applies the active theme's palette (one of the four in `src/themes/`) as `--gammon-*` CSS custom properties on `<html>`; the animation-duration custom properties (`--gammon-anim-checker-slide`, etc.) mirror the JS values from `src/themes/traditional.ts`.
- **Display-only components** consume state with `useGameState()` and render. Command-emitting components (Controls, Settings) also call `useGameDispatch()`.

## Where to look next

- For "how do I add a new UI component?" see `docs/extending.md`.
- For the Sprint 8 supporting-UI catalogue (move log, settings, stats, resign), see `docs/decisions/0009-supporting-ui.md`.
- For the visual polish details (theme module shape, no animation library, layout strategy), see `docs/decisions/0011-visual-polish-theme-and-animations.md`.
