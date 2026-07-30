# Architecture

Canonical reference for the Gammon codebase. This document is the place a new contributor should read first to understand how the layers fit together. Per-module detail lives in the module READMEs (`src/<module>/README.md`); per-decision history lives in `docs/decisions/`.

## System overview

Gammon is a static single-page web app. There is no backend. State lives entirely in the browser, persisted to `localStorage`. The architecture is a clean four-layer stack: pure logic at the bottom, React on top, no shortcuts between.

```
+----------------------------------------------------------+
|                    React UI (src/ui/)                    |
|  Board, Controls, GameProvider, dialogs, panels          |
+----------------------------------------------------------+
                              |
                              | dispatches actions / reads state
                              v
+----------------------------------------------------------+
|                  state reducer (src/state/)              |
|  game.ts (reducer)   persistence.ts   settings.ts        |
|                       stats.ts                           |
+----------------------------------------------------------+
                              |
                              | calls into pure logic
                              v
+----------------------------------+   +-------------------+
|       rules engine (src/rules/)  |   |   AI (src/ai/)    |
|  board, moves, turnPlay, bearOff |   | beginner/         |
|  win, match, pipCount, notation  |   | intermediate/     |
+----------------------------------+   | expert/expert-plus
                              ^         | + heuristics      |
                              |         +-------------------+
                              |                  |
                              +------------------+
                                         |
                                         v
                              +----------------------+
                              |   dice (src/dice/)   |
                              |   rng + dice         |
                              +----------------------+
```

The bottom three boxes — `rules`, `ai`, `dice`, and the pure portion of `state` — never import React, never touch the DOM, and never read `localStorage` or `window`. ESLint enforces this with `no-restricted-imports` and `no-restricted-globals` rules scoped to those folders (see `eslint.config.js`).

## Layer model

| Layer  | Folder        | Allowed to import                             | Notes                                                                                                                                            |
| ------ | ------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rules  | `src/rules/`  | other rules modules, `src/dice/` (types only) | Pure. The source of truth for legality.                                                                                                          |
| AI     | `src/ai/`     | `src/rules/`, `src/dice/` (types + Rng iface) | Pure. Strategies cannot see future dice.                                                                                                         |
| Dice   | `src/dice/`   | nothing internal                              | Pure. Wraps `crypto.getRandomValues`; seeded test mode.                                                                                          |
| State  | `src/state/`  | `src/rules/`, `src/ai/`, `src/dice/`          | Pure (the reducer is a pure function). `persistence.ts` accepts a `StorageLike` injected by the UI; it does not reach for `localStorage` itself. |
| UI     | `src/ui/`     | everything                                    | React components + the `GameProvider` that wires the reducer to `localStorage` and the AI driver.                                                |
| Themes | `src/themes/` | nothing internal                              | Plain data — colour palettes, gradient ids, font stacks.                                                                                         |

The architectural invariants in [`CLAUDE.md`](../CLAUDE.md) are the ground truth. The most load-bearing ones are:

1. **Pure modules stay pure.** No React, no DOM, no `localStorage`, no `window`.
2. **The AI cannot cheat.** Structurally enforced — see the next section.
3. **AI difficulty levels are the Strategy pattern.**
4. **Pointer events, not HTML5 drag-and-drop** (broken on iOS Safari).
5. **Dice come from `crypto.getRandomValues`, with a seedable test mode.**
6. **Persistence is `localStorage`, schema-versioned.**
7. **Doubling cube is opt-in (Phase 2 shipped).** Off by default via `Settings.cubeEnabled`.

## The "AI cannot cheat" property

The PRD requires that the computer opponent operates under exactly the same rules as the human player. Most projects achieve this with discipline; we make it structural so a careless contributor can't break it.

Three independent fences:

1. **Function signature.** `AIStrategy.chooseTurnPlay` (in `src/ai/strategy.ts`) takes only:
   - `legalPlays: ReadonlyArray<TurnPlay>` — already enumerated by the rules engine. The strategy must return one of these references; it cannot fabricate a move.
   - `context: { board, side, dice, rng }` — the board state, which side it's playing, the dice that were rolled before it was called, and an injected `Rng` for tie-break randomisation.

   The strategy never sees future rolls because by the time it is called, the dice for the current turn have already been rolled and locked in by the reducer's `RollDice` action.

2. **No RNG access in strategies' module surface.** Strategies receive `context.rng` as the only randomness source. There is no global RNG handle to import. Tests pass `seededRng(N)` so strategy decisions are deterministic per seed. See ADR-0007.

3. **ESLint rules.** `eslint.config.js` applies `no-restricted-imports` to `src/ai/**/*.{ts,tsx}` so `react`, `react-dom`, and `../ui/*` cannot be imported. `no-restricted-globals` blocks `window`, `document`, and `localStorage`. The strategies cannot route around the function signature by reaching for shared state.

The reducer applies the AI's chosen play move-by-move through the same `MoveChecker` action the human dispatches (`src/ui/GameProvider.tsx` AI turn driver, lines ~119–203). There is no AI-only fast path; if the AI returned an illegal move, the reducer would reject it as a no-op exactly as it would for a human.

## Data flow for a single human turn

A complete turn from "user clicks Roll" to "AI's turn begins" passes through every layer. References below cite file paths and approximate line numbers.

1. **User clicks Roll** in `Controls.tsx`. The handler dispatches `{ type: 'RollDice' }`.

2. **Reducer rolls dice** (`src/state/game.ts` ~line 264). The `RollDice` branch:
   - Refuses if the game is already over or dice are already set.
   - Calls `rollDice(rng)` (`src/dice/dice.ts` line 35) which calls `rng.nextInt(6) + 1` twice.
   - Expands the dice to a 2- or 4-element `diceRemaining` array, captures a `TurnSnapshot`, and returns the new state. Since 2026-06-07, `RollDice` no longer auto-passes on a dance: the player sees the dice they rolled, then taps to pass (`canExtendTurn === false` surfaces the End-turn affordance). The `(no play)` notation entry and `lastTurnDanced` are set by `EndTurn`, not `RollDice`.

3. **GameProvider's saveEffect persists** (`src/ui/GameProvider.tsx` ~line 87) the new state to `localStorage` via `saveGame(state, storage)` from `src/state/persistence.ts`.

4. **DiceTray re-renders** showing the rolled values; **Board** re-renders highlighting that the human can pick a source.

5. **User clicks a source point.** The Board's pointerdown handler computes which `Position` the event hit (numbered point / bar / off) and dispatches `{ type: 'SelectSource', position }`. The reducer (`game.ts` ~line 312) validates that the side has a checker there and stores `selection`.

6. **User clicks a destination point.** Pointerup handler dispatches `{ type: 'MoveChecker', from, to }`. The shared `reduceMove` helper (`game.ts` ~line 532):
   - Calls `isLegalMove` (`src/rules/moves.ts` ~line 232). On illegal: clears selection and returns.
   - Resolves the consumed die via `dieForLegalMove`.
   - Calls `applySingleMove` (`src/rules/turnPlay.ts` ~line 99) which decrements the source, sends any blot on the destination to the bar, and places the moving checker.
   - Removes the consumed die from `diceRemaining`, appends a new `TurnSnapshot`, appends to `turnMoves`/`turnHits`.
   - Calls `checkGameOver` (`src/rules/win.ts` ~line 67). On win: folds the result into `match` via `applyGameResult` (`src/rules/match.ts` ~line 94) and into `stats` via `applyGameResultToStats`, flushes the move-log entry via `notateTurn` (`src/rules/notation.ts`).

7. **Animation.** The flat `<CheckersLayer>` group (`src/ui/CheckersLayer.tsx`, ADR-0015) renders every disc as a stable-identity `<g class="gammon-checker">` whose `transform` updates between renders; CSS interpolates the move into a slide. `animationDurations.checkerSlideMs` (`src/themes/traditional.ts`) is **400 ms** (Sprint 9 shipped 150 ms; ADR-0013 took it 150→350; an ADR-0011 follow-up went 350→600 — but until ADR-0015 the move-rendering path was unmounting and re-mounting the `<Checker>` between positions, so the transition never actually fired and the duration was effectively unused. With the slide now real, ADR-0015 walks the duration back to 400 ms — the mid-range of "trackable but snappy"). `prefers-reduced-motion` short-circuits to 0 ms via a `@media` query in `styles.css`.

8. **User clicks Done** when no more legal moves remain. `Controls.tsx` gates the button on `canExtendTurn(state)` (`game.ts` ~line 602). Dispatches `{ type: 'EndTurn' }`. Reducer flushes the notation entry, swaps `sideToMove`, clears dice / snapshots / turn-moves / selection.

9. **AI turn begins.** `GameProvider`'s AI effect (lines ~119–203) sees `sideToMove !== humanSide`. It dispatches `RollDice`, then on the next render reads the rolled dice, calls `legalTurnPlays(board, side, dice)` (`src/rules/turnPlay.ts` ~line 151) for the full enumeration, and calls `strategyById(state.aiDifficulty).chooseTurnPlay(plays, context)`. The chosen play's moves are dispatched through `MoveChecker` on a `setTimeout` chain so the human sees them animate, then `EndTurn` fires.

10. **SaveEffect persists** after each dispatched action. By the time the user looks back, `localStorage['gammon:gameState']` reflects the post-AI-turn state.

## Persistence model

Persistence is a single JSON blob in `localStorage` under the key `gammon:gameState`. The schema is versioned by the integer `SCHEMA_VERSION` exported from `src/state/game.ts` (currently **8**).

### Save policy

`GameProvider` writes after every state change via a `useEffect` that depends on `[state, storage]`. The save is JSON-serialised; the `GameState` shape is intentionally JSON-friendly (no `Date`, no `Map`, no `Set`).

### Load policy

On mount, `GameProvider` calls `loadGame(storage)` (`src/state/persistence.ts` ~line 54). `loadGame` returns `null` if any of the following hold:

- nothing is stored under the key;
- the stored value is not valid JSON;
- the stored object's `schemaVersion` can't be migrated up to `SCHEMA_VERSION` (a _newer_ future version, or an older version with no path through the migration chain — see below);
- the stored object fails a lightweight structural check (`isPlainGameStateShape`) after migration.

A `null` return causes the provider to fall back to `initialGameState()` — a fresh starting position.

### Migration policy

**Forward-migrate when a path exists; discard only when it doesn't (ADR-0027).**

`loadGame` runs a saved blob through the forward-migration chain (`MIGRATIONS` + `migrateToCurrent` in `src/state/persistence.ts`), upgrading it one version at a time from the saved version up to `SCHEMA_VERSION`. A save is discarded (and the caller starts fresh) only when:

- its `schemaVersion` is _newer_ than this build understands (can't downgrade); or
- it is an older version with a gap in the chain (no migration registered for some step); or
- the migrated blob fails the structural shape check.

This preserves an in-progress match across updates whenever a migration step is provided, while still failing closed for shapes the app can't safely carry forward. Each future `SCHEMA_VERSION` bump should add a matching `MIGRATIONS` entry.

ADRs 0005, 0006, 0007, 0008, 0009 each document a schema bump. The current version is **v8** (v7 added the doubling cube, ADR-0020; v8 added speed-play tap input, ADR-0026).

### Why the persistence module doesn't import `localStorage`

`src/state/persistence.ts` declares a small `StorageLike` interface:

```ts
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
```

The UI layer (`src/ui/GameProvider.tsx`) reads `globalThis.localStorage` and passes it to `loadGame` / `saveGame`. This keeps `state/persistence.ts` pure (the ESLint `no-restricted-globals` rule on `state/**` blocks `localStorage` directly) and lets tests inject in-memory fakes.

## Match-play scoring

Match state lives at `state.match: MatchState` (defined in `src/rules/match.ts`):

```ts
interface MatchState {
  readonly target: number; // points required to win
  readonly score: { white: number; black: number };
  readonly cubeValue: CubeValue; // 1 | 2 | 4 | 8 | 16 | 32 | 64
  readonly cubeOwner: 'center' | Side; // 'center' until first accepted double
  readonly pendingOffer: CubeOffer | null; // a double awaiting Take/Drop
  readonly isCrawfordGame: boolean;
  readonly postCrawford: boolean;
}
```

When `reduceMove` (`game.ts` ~line 532) detects a game-over via `checkGameOver`, it folds the `GameResult` into the running match score in the same atomic reducer step:

```ts
const gameResult = checkGameOver(board);
const nextMatch = gameResult ? applyGameResult(state.match, gameResult) : state.match;
```

`applyGameResult` (`src/rules/match.ts` ~line 115) awards `result.points * match.cubeValue` to the winner. `result.points` is 1 for a normal win, 2 for a gammon, 3 for a backgammon (see `src/rules/win.ts`); the cube (shipped in Phase 2) multiplies that stake, so a gammon with the cube at 2 is worth 4 match points.

Match-end is reported by `isMatchOver(match)` and `matchWinner(match)`. The reducer's `NewGame` action is "smart": it preserves match score if the match is still in progress, but resets to a fresh match when the match has ended. `NewMatch` always resets. `SetMatchTarget` is rejected mid-match (see ADR-0008).

## AI Strategy pattern

The `AIStrategy` interface in `src/ai/strategy.ts`:

```ts
interface AIStrategy {
  // built-ins use 'beginner' | 'intermediate' | 'expert' | 'expert-plus';
  // the field is typed `string` so tournament-only engines can use any id
  readonly id: string;
  readonly displayName: string;
  chooseTurnPlay(legalPlays: ReadonlyArray<TurnPlay>, context: AIStrategyContext): TurnPlay;
  shouldOfferDouble(context: AICubeContext): boolean; // ADR-0021 cube competence
  shouldAcceptDouble(context: AICubeContext): boolean;
}
```

Four implementations live as singletons in `src/ai/`:

- `beginner.ts` — ranks plays with `BEGINNER_WEIGHTS` (which zero the blot-related terms), takes the top 50%, and picks one with a "best of two" sample biased toward the front. Result: often plays a top move, but sometimes a deliberate mid-tier one. Ignores blot exposure entirely.
- `intermediate.ts` — ranks with `DEFAULT_WEIGHTS`. With one uniform draw on `[0, 100)`: pick #1 70%, #2 20%, #3 10%.
- `expert.ts` — ranks with `EXPERT_WEIGHTS` (tighter blot weighting, more home-board emphasis). Pick #1 95%, #2 5%.
- `expertPlus.ts` — a 2-ply expectimax tier with a richer evaluator (containment, builders, effective pip count, closeout proximity) and a tuneable-constants module at `src/ai/expertPlusConfig.ts` (ADR-0025).

Shared evaluation primitives in `src/ai/heuristics.ts`:

- `pipCount`, `blots`, `pointsHeld`, `homeBoardPoints`, `primeLength`, `barPenalty`, `racePosition`, `blotExposure`, `evaluatePosition`. The Sprint-12 additions for `expert-plus`: `containment`, `builders`, `effectivePipCount`, `closeoutProximity`. Cube competence (ADR-0021) reads `cubeWinChance`.
- `EvaluationWeights` interface, `DEFAULT_WEIGHTS`, `EXPERT_WEIGHTS`, `BEGINNER_WEIGHTS` constants.
- `evaluatePosition(board, side, weights)` returns a scalar score; positive favours `side`. The composite is symmetric — each feature is computed for both sides and the difference is what feeds the score, so reducing the opponent's pip count is correctly priced.

`src/ai/index.ts` exports `strategyById(id)` for the UI driver and `ALL_STRATEGY_IDS` for the settings dropdown.

`deterministicShuffle(items, rng)` (Fisher–Yates, exported from `strategy.ts`) is provided so strategies don't reach for `Array.prototype.sort` with a randomised comparator (which is non-uniform).

## Rules engine pure-module API

The public surface, by file. All functions are pure: input → output, no side effects.

| File          | Public function                                    | Contract                                                                                                                                                        |
| ------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `board.ts`    | `initialBoard()` / `emptyBoard()`                  | Build a starting / empty `Board`.                                                                                                                               |
|               | `isPointIndex(n)` / `isPosition(p)`                | Type guards.                                                                                                                                                    |
|               | `getPoint(board, point)`                           | Read-only point lookup. Throws on bad index.                                                                                                                    |
|               | `checkerCount(board, side)`                        | Sum of side's checkers across the board.                                                                                                                        |
|               | `placeChecker / removeChecker / moveOneChecker`    | Low-level board mutations (return a new board). No legality check; for use by the reducer and `applySingleMove`.                                                |
| `moves.ts`    | `legalMoves(board, side, dice)`                    | The set of legal **single-die** moves. Bar entry has priority (when `board.bar[side] > 0`, only entry moves are returned). Bear-off appended when `canBearOff`. |
|               | `legalDestinationsFrom(board, side, dice, from)`   | Used by the UI to highlight legal destinations.                                                                                                                 |
|               | `isLegalMove(board, side, dice, from, to)`         | Used by the reducer to gate `MoveChecker`.                                                                                                                      |
|               | `dieForMove(board, side, dice, from, to)`          | Which die value would the move consume.                                                                                                                         |
| `turnPlay.ts` | `legalTurnPlays(board, side, dice)`                | The set of legal **full-turn** plays. Pruned by must-use-max-dice and forced-higher-die. The AI consumes this.                                                  |
|               | `applySingleMove(board, move, side)`               | Apply one move with hit semantics. Returns `{board, hit}`.                                                                                                      |
|               | `isDanced(board, side, dice)`                      | True iff bar-on with no entry possible.                                                                                                                         |
|               | `distinctLegalEndPositions(board, side, dice)`     | One representative path per unique resulting position. Used by Show Moves.                                                                                      |
| `bearOff.ts`  | `canBearOff(board, side)`                          | All 15 in the home board, none on the bar.                                                                                                                      |
|               | `bearOffMoves(board, side, dice)`                  | Per-die bear-off moves with proper overshoot.                                                                                                                   |
|               | `bearOffDestinationsFrom(board, side, dice, from)` | UI helper — returns `['off']` or `[]`.                                                                                                                          |
| `win.ts`      | `checkGameOver(board)`                             | Returns `GameResult` (winner / loser / type / points) or `null`. Classifies normal vs. gammon vs. backgammon.                                                   |
| `match.ts`    | `newMatch(target)`                                 | Fresh match state.                                                                                                                                              |
|               | `applyGameResult(match, result)`                   | Fold a `GameResult` into the running score.                                                                                                                     |
|               | `isMatchOver(match)` / `matchWinner(match)`        | Match end detection.                                                                                                                                            |
|               | `nextMatchForNewGame(match)`                       | Roll cube/Crawford state forward for the next game, preserving score.                                                                                           |
|               | `canOfferDouble` / `offerDouble`                   | Cube-offer legality gate and the offer transition (ADR-0020).                                                                                                   |
|               | `acceptDouble` / `dropDouble` / `nextCubeValue`    | Take (cube doubles + ownership transfers), drop (offerer wins the stake), and the doubled-value helper.                                                         |
| `pipCount.ts` | `pipCountFor(board, side)` / `pipCounts(board)`    | Pip-distance summary used by the UI.                                                                                                                            |
|               | `distanceToOff(side, point)`                       | Per-point distance for white / black.                                                                                                                           |
| `notation.ts` | `notateTurn(moves, side, hits)`                    | Render one turn as a single line in standard notation (e.g., `8/5 6/5`, `25/22*`, `6/Off`, `(no play)`). Doubles compact (e.g., `6/5(4)`).                      |

## Input pipeline

All pointer interaction routes through one handler on the SVG root in `src/ui/Board.tsx`. Click-and-click and drag-and-drop share the same selection-and-commit state machine:

```
pointerdown on a position with our own checker:
  - record source, dispatch SelectSource(source) immediately
  - start tracking pointer position

pointermove (while pointer is down):
  - if cursor moved > DRAG_THRESHOLD (6 px), enter "active drag":
    show ghost checker following the pointer

pointerup:
  - active drag    -> hit-test target. If valid, MoveChecker; else
                      ClearSelection. Either way, drag ends.
  - not active drag -> the SelectSource still stands. The next
                       pointerup on a different position commits the
                       move (classic click-and-click).

tap source twice -> SelectSource toggles selection off (handled by
                    the reducer, see game.ts SelectSource branch).
```

**Speed-play tap mode** (ADR-0026; on by default). When `Settings.speedPlayEnabled` is true and dice are rolled, `Board.tsx` skips the pointerdown `SelectSource` and instead dispatches `SpeedPlayTap` at pointerup if no drag occurred. The reducer's `SpeedPlayTap` commits a single-die move from the tapped source using the **left** die (or the right die as fallback if the left is unplayable from that source), running through the same `MoveChecker` machinery (so undo / animation / move-log all "just work"). Tapping the dice fires `FlipDice`, which swaps the next two remaining dice — flipping has no game-state effect beyond reordering `diceRemaining`, so it neither pushes a snapshot nor gets undone separately. Drag-and-drop still works in speed-play mode because the speed-play commit waits for pointerup.

**Pointer events only.** Native HTML5 drag-and-drop (`dragstart`, `dragover`, `drop`) is broken on iOS Safari for our use case; we never use it.

**Keyboard navigation** is a separate input modality (CLAUDE.md invariant 4 keeps the two pipes apart). Each interactive position is a `<rect>` with `tabIndex={0}` and an `aria-label`. Enter/Space selects, Escape cancels, Arrow keys move focus along the row. Tab order is point 24 → 1, then bar, then off. See ADR-0012.

The `Controls.tsx`, `SettingsPanel.tsx`, `RulesHelp.tsx`, `ResignDialog.tsx`, and `GameOverPanel.tsx` are standard accessible React components — buttons with focus management, dialogs with `useFocusTrap` (`src/ui/useFocusTrap.ts`).

## Animation system

CSS-only. No animation library.

`src/themes/traditional.ts` exports `animationDurations`:

```ts
export const animationDurations = {
  checkerSlideMs: 400, // ADR-0015 — see file for the 150 → 350 → 600 → 400 history
  hitToBarMs: 250,
  diceTumbleMs: 400,
  turnHandoffMs: 500,
  aiPreviewFlashMs: 150, // ADR-0013 source flash
  aiPreviewHoldMs: 200, // ADR-0013 destination hold
};
```

The values are mirrored as CSS custom properties (`--gammon-anim-*`) in `src/styles.css`. The board's `<Checker>` and `<DiceTray>` components apply CSS transitions on `transform` / `opacity` driven by these custom properties. Hit-to-bar uses a shorter duration than the slide on purpose (ADR-0013 §2): the hit travel co-occurs with the hitting checker's slide and overshooting it would delay the visual settle.

**AI move-preview cue (ADR-0013).** When the AI is about to play a move, `GameProvider.tsx` runs a per-move FLASH/SLIDE/HOLD cycle (default 150 / 350 / 200 ms = 700 ms total). A coloured-stroke ring on the source point flashes before the slide; a gentler ring on the destination holds after. The cue lives in `AIPreviewContext` (a separate React context) — **not** in the persisted reducer — because it's ephemeral viewer feedback with no game-logic meaning. `Point.tsx` reads the context and renders the overlay when its index matches. The cue colour is cyan-blue (`--gammon-ai-preview-color: #4cc4ff`), distinct from the warm-gold selection accent and the sage-green legal-target accent.

`prefers-reduced-motion` is respected via a `@media` block in `styles.css` that drops the durations to 0 ms. ADR-0011 documents the choice not to depend on Framer Motion or Greensock — the entire animation system is ~50 lines of CSS plus four constants.

## Test architecture

Four tiers, distinguished by where they live and what they test.

### Unit tests — `tests/unit/`, run by `npm test`

Single pure module per test file. Fast (sub-millisecond). Coverage threshold: 95% on `src/rules/`, `src/ai/`, `src/dice/`, `src/state/`. Examples:

- `board.test.ts` — board factory, place/remove/move primitives.
- `moves.test.ts` — per-die legal-move generation.
- `turnPlay.test.ts` — full-turn search, dedup, max-dice and higher-die filters.
- `bearOff.test.ts`, `win.test.ts`, `match.test.ts`, `notation.test.ts`, `pipCount.test.ts`.
- `rng.test.ts` — `cryptoRng` and `seededRng` correctness.
- `dice.test.ts` — `rollDice` and `isDoubles`.
- `game.test.ts`, `turnLifecycle.test.ts`, `sprint8Reducer.test.ts` — reducer.
- `strategy.test.ts`, `heuristics.test.ts`, `strategyStrength.test.ts` — AI.
- `themes.test.ts`, `contrast.test.ts` — palette and contrast utilities.
- `settings.test.ts`, `stats.test.ts`.

### Integration tests — `tests/integration/`, run by `npm test`

Multiple modules composed; no DOM. Examples:

- `persistence.test.ts` — round-trip a `GameState` through `saveGame`/`loadGame` with an in-memory `StorageLike`. Test that mismatched `schemaVersion` returns `null`.
- `diceFairness.test.ts` — roll 100 000 dice through `seededRng`, run a χ² test, assert uniform distribution and even doubles rate. ADR-0012 records the sample size and seed choice.
- `sprint8.test.ts` — settings + stats + reducer composition.

### Component tests — `tests/component/`, run by `npm test`

React Testing Library + jsdom. Render one component at a time (often inside a `<GameProvider>` with seeded `initialState`), simulate input via `@testing-library/user-event`, assert on rendered DOM and `getByRole` / `getByTestId`. Examples:

- `Board.test.tsx`, `Highlights.test.tsx`, `ShowMovesOverlay.test.tsx`.
- `Controls.test.tsx`, `ControlsLifecycle.test.tsx`, `SettingsPanel.test.tsx`, `MoveLog.test.tsx`, `Scoreboard.test.tsx`, `PipCount.test.tsx`.
- `GameOverPanel.test.tsx`, `ResignDialog.test.tsx`, `RulesHelp.test.tsx`.
- `Keyboard.test.tsx` — keyboard navigation parity.
- `FocusTrap.test.tsx`, `TouchTargets.test.tsx`, `VisualTheme.test.tsx` — a11y, touch target sizes, and visual theme verification using **computed-style assertions** rather than pixel snapshots (ADR-0011).

### E2E tests — `tests/e2e/`, run by `npm run test:e2e`

Playwright. Two profiles: `desktop-chrome` and `ipad-safari` (landscape). Build + preview server provided by `playwright.config.ts`'s `webServer`. Files:

- `smoke.spec.ts` — landing page loads.
- `board.spec.ts` — click-and-click and drag-and-drop moves; persistence round-trip; illegal-move rejection; bar entry.
- `ai.spec.ts` — full game vs. beginner; Done / Undo / Reset turn lifecycle.
- `match.spec.ts` — short-match playthrough; match-target gating.
- `keyboard.spec.ts` — full keyboard-only run.
- `touch.spec.ts` — touch-only run on the iPad profile; touch-target audit.
- `sprint8.spec.ts` — Show Moves, settings, move log, resign.
- `visual.spec.ts` — computed-style smoke checks per ADR-0011.

#### `addInitScript` for state seeding (ADR-0010)

Most e2e tests need to start from a contrived position (specific dice, specific layout). The shared `seedState(page, opts)` helper writes a `GameState` blob to `localStorage` **before** the page's own scripts execute, via `page.context().addInitScript(...)`. This avoids a race between the test's `setItem` and the `GameProvider`'s mount-side `saveEffect` that was flaky on the iPad-Safari profile under parallel-worker load. ADR-0010 has the full diagnosis.

### Coverage gates

Configured in `vitest.config.ts`:

```ts
thresholds: {
  lines: 80,
  functions: 80,
  branches: 80,
  statements: 80,
}
```

The PRD asks for ≥ 95% on the pure modules; the tier separation makes that achievable because each pure module is tested in isolation and densely.

`npm run coverage` is the gate command; CI would run it before allowing a merge (no CI is configured in Phase 1 — see ADR-0001).

## Where to look next

- **Adding a new feature?** Read `docs/extending.md` first.
- **Confused about a specific historical decision?** Browse `docs/decisions/`. Each ADR has a one-line summary in `docs/decisions/log.md`.
- **Working on a single module?** Each module's README (e.g., `src/rules/README.md`) lists its public API and invariants in 30–50 lines.
- **Questions about the rules engine API contract?** The TSDoc on each exported symbol is the canonical reference; this document and the module READMEs paraphrase but the source comments are authoritative.
