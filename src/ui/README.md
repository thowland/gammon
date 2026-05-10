# `src/ui/` — React components

Every React component lives here. The pure layers (`rules/`, `ai/`, `dice/`, `state/`) reach into the UI never; the UI reaches into them through the `GameProvider`.

## Invariants

- **Components consume state via `useGameState()` and dispatch via `useGameDispatch()`.** Both come from `GameProvider.tsx`. Don't read `localStorage` from a component — the provider handles persistence.
- **Pointer events only.** No native HTML5 drag-and-drop (broken on iOS Safari). `Board.tsx`'s pointerdown/move/up handlers are the canonical input pipeline.
- **Keyboard handled separately at the component level.** Each interactive position is a focusable `<rect>` with `tabIndex={0}` and an `aria-label`. Enter/Space selects, Escape cancels, Arrow keys move focus along the row.

## File overview

| File                   | Role                                                                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GameProvider.tsx`     | The React context that owns the reducer, wires it to `localStorage`, and runs the AI turn driver.                                                            |
| `Board.tsx`            | The single SVG board. Owns the pointer-event state machine and renders all checkers, points, bar, off-tray, dice, and (when enabled) the Show Moves overlay. |
| `BoardDefs.tsx`        | SVG `<defs>` block (gradients, filters, clip paths).                                                                                                         |
| `Point.tsx`            | One numbered point — triangle inlay + label + focus ring.                                                                                                    |
| `Checker.tsx`          | One stacked checker. CSS transition on `transform` for the slide animation.                                                                                  |
| `Bar.tsx`              | The bar dividing the two halves; renders bar checkers per side.                                                                                              |
| `OffTray.tsx`          | The bear-off tray on each side of the board.                                                                                                                 |
| `DiceTray.tsx`         | The dice display. Tumble animation on roll.                                                                                                                  |
| `ShowMovesOverlay.tsx` | The arrow overlay rendered above the board when Show Moves is on.                                                                                            |
| `Controls.tsx`         | Roll / Done / Undo / Reset Turn / Show Moves / Resign / Settings / Help buttons.                                                                             |
| `Scoreboard.tsx`       | Match score and target.                                                                                                                                      |
| `PipCount.tsx`         | Per-side pip count, hidden when `settings.pipCountVisible` is false.                                                                                         |
| `MoveLog.tsx`          | The collapsible side panel listing committed turns in standard notation.                                                                                     |
| `SettingsPanel.tsx`    | The settings dialog (difficulty, match length, theme placeholder, toggles, stats, Reset Stats button).                                                       |
| `RulesHelp.tsx`        | The `?` help dialog with rules summary.                                                                                                                      |
| `ResignDialog.tsx`     | The resign confirmation dialog.                                                                                                                              |
| `GameOverPanel.tsx`    | The end-of-game / end-of-match overlay with "New Game" / "New Match".                                                                                        |
| `useFocusTrap.ts`      | A hook used by every modal dialog to trap Tab focus inside the dialog.                                                                                       |
| `layout.ts`            | SVG layout constants (board width, point width, checker radius, etc.).                                                                                       |

## Conventions

- **`data-testid`** is used pervasively for component and e2e tests. Outermost wrapper of each component carries a kebab-case test id matching the component name (`pip-count`, `move-log`, etc.). Each numbered point is `point-N`; bar/off are `point-bar-{side}` / `point-off-{side}`.
- **Styling.** Single global stylesheet at `src/styles.css`. The traditional theme exposes its colours and gradient ids via `src/themes/traditional.ts`; CSS custom properties (`--gammon-anim-checker-slide`, etc.) mirror the JS animation durations.
- **Display-only components** consume state with `useGameState()` and render. Command-emitting components (Controls, Settings) also call `useGameDispatch()`.

## Where to look next

- For "how do I add a new UI component?" see `docs/extending.md`.
- For the Sprint 8 supporting-UI catalogue (move log, settings, stats, resign), see `docs/decisions/0009-supporting-ui.md`.
- For the visual polish details (theme module shape, no animation library, layout strategy), see `docs/decisions/0011-visual-polish-theme-and-animations.md`.
