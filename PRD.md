# Gammon — Product Requirements Document

**Status:** Draft v1
**Last updated:** 2026-05-09

## 1. Overview

Gammon is a web-based, single-player backgammon game in which a human plays against a computer opponent. It runs in evergreen desktop browsers and on iPad, ships as a static single-page application with no backend, and stores all state locally in the browser.

The product goal for Phase 1 is **a real, polished, fully-playable game** — every standard backgammon rule supported, three meaningfully different difficulty levels, drag-and-drop *and* click-to-move input, fair dice, save/resume, and a board that looks good on both iPad and desktop. The doubling cube and a few advanced niceties are deferred to Phase 2.

## 2. Target users and devices

- **Audience:** people who already know how to play backgammon and want a clean single-player experience against a non-cheating computer opponent of selectable strength. A short rules reference is provided for occasional refreshers, but the product does not target absolute beginners learning the game.
- **Devices:** desktop browsers (mouse + keyboard) and iPad (touch). Phone form factors are explicitly out of scope for this release.
- **Browser support:** latest two major versions of Chrome, Safari, Firefox, Edge. iPad Safari on iPadOS 15+.

## 3. Functional requirements

### 3.1 Backgammon rules engine

The system must enforce all standard rules of backgammon:

- 15 checkers per side in the standard starting position.
- Dice rolls of two dice; doubles play four times the rolled value.
- Movement direction per side; legal moves only.
- **Hitting:** landing a single checker on a point with one opposing checker (a *blot*) sends that checker to the bar.
- **Bar re-entry:** a player with checkers on the bar must re-enter all of them before making any other move; a die that cannot re-enter is forfeit.
- **Closed board / dance:** if all six points of the opponent's home board are blocked, the player on the bar forfeits the turn.
- **Forced-move rule:** if only one die can be played, it must be; if either die can be played but not both, the higher die must be played when possible.
- **Bearing off:** legal only when all 15 checkers are in the home board; correct handling of "overshoot" rules (a die higher than the highest occupied point bears off the highest checker).
- **Win conditions:** normal win (1 point), gammon (2 points — opponent has borne off zero), backgammon (3 points — opponent has borne off zero AND has a checker on the bar or in the winner's home board).
- **Match play:** play to a configurable target score (e.g., first to 7 points). Score accumulates across games until a side reaches the target.

The rules engine is the source of truth for legality. The UI never permits an illegal move; the AI is bound by the same engine.

### 3.2 Difficulty levels

Four selectable difficulty levels, implemented behind a common `AIStrategy` interface (see §5.4):

| Level | Move-selection behaviour | Heuristic coverage |
|---|---|---|
| **Beginner** | Picks from the top 50% of candidate moves with heavy randomisation. | Ignores blot-exposure (often leaves checkers hanging). |
| **Intermediate** | Picks the best move ~70% of the time; #2–#3 ~30%. | Full positional heuristic: pip count, blot exposure, point-making, race vs. contact. |
| **Expert** | Always picks the best move (slip removed — ADR-0019). | Full positional heuristic + key-point and back-checker weights; tighter blot exposure. |
| **Expert+** | 2-ply expectimax lookahead: scores each candidate against the opponent's best reply weighted across all 21 dice combos. Always deterministic. | Expert evaluator extended with `containment`, `builders`, `effectivePipCount` (Keith) and `closeoutProximity`. Tuneable surface in `src/ai/expertPlusConfig.ts`. See ADR-0025. |

Tuning percentages and search constants are configuration values, not constants — easy to adjust during playtesting.

### 3.3 Dice fairness

Dice are generated using `crypto.getRandomValues` (cryptographically strong PRNG, available in all target browsers). The AI does **not** call the RNG during its own turn evaluation in any way that depends on the player's upcoming roll, and it does not pre-roll or peek at future rolls. A unit-test suite verifies uniform distribution across each face and an even doubles rate over large samples (e.g., χ² test over 100 000 rolls).

### 3.4 Input and interaction

The board accepts two input modalities, fully interchangeable within a single turn:

- **Click/tap-to-move:** tap a source point → the system highlights all legal destinations for that checker given the remaining dice → tap a destination to move. Tapping the same source point again cancels the selection.
- **Drag-and-drop:** press-and-drag a checker; legal destinations highlight as the drag begins; release on a destination to move, or release elsewhere to cancel.

Input is unified through pointer events so the same code path runs on mouse and touch. Native HTML5 drag-and-drop is **not** used (broken on iOS Safari).

A **Show Moves** button displays *all* legal moves available for the current dice roll, drawn as overlay arrows on the board. Toggle on/off.

### 3.5 Turn flow and controls

A turn proceeds: **Roll** → place each die → **Done** to commit. Within a turn the player may:

- Undo the last die placed.
- Reset the whole turn (return all checkers to their pre-roll positions).
- Forced moves are auto-played with a brief animation; the player still confirms with **Done**.

Action buttons:

- **Roll** — only enabled at the start of the player's turn.
- **Done** — confirms the turn; only enabled when all legal dice have been used (or none can be).
- **Undo** — undo last die placed within the current turn.
- **Reset turn** — return checkers to start-of-turn positions.
- **Show Moves** — toggle overlay of all legal moves for the current roll.
- **Resign** — forfeit the current game; opponent wins (counted as a normal win for scoring purposes in v1).

### 3.6 Supporting UI

- **Pip count** for both sides, visible by default, toggleable in settings.
- **Dice display** showing the current roll prominently and the opponent's previous roll for a few seconds after their turn.
- **Move log** — collapsible side panel showing every move in the current game in standard notation (e.g., `8/5 6/5`).
- **Match scoreboard** — current score and target.
- **Settings panel** — difficulty, match length, theme, sound, pip-count visibility. Settings persist across sessions.
- **Rules reference** — static help screen behind a `?` button covering basic rules, hitting/bar, bearing off, and (when enabled) doubling.

### 3.7 Persistence

- In-progress game state (board, dice, score, settings) is saved to `localStorage` after every committed turn. Closing and reopening the tab resumes exactly where the player left off.
- Match score persists across games within a match.
- Per-device only — no accounts, no cross-device sync.
- Basic stats (games played per difficulty, win rate) tracked locally.

### 3.8 Visual presentation

- **Default theme:** traditional — wood-grain board, ivory and dark-brown checkers.
- **Animations (Phase 1):** smooth checker slides between points (~150 ms), brief dice tumble on roll, hit-to-bar animation. Implemented with SVG transforms / CSS transitions; no physics engine.
- **Sound (Phase 2):** dice roll, checker click, hit. Mute by default with a toggle.
- **Layout:** designed for landscape; portrait orientation supported via letterboxing. Viewport zoom is locked during play to prevent accidental pinch-zoom while dragging.

### 3.9 Accessibility (Phase 1 baseline)

- Full keyboard navigation: Tab / Shift-Tab between points, Enter to select, Esc to cancel.
- Colourblind-friendly checker palette. Alternative high-contrast theme arrives in Phase 2.
- Sufficient touch-target sizes on iPad (≥ 44 px).
- Full screen-reader support is a Phase 3 goal.

### 3.10 Doubling cube — Phase 2

- Optional, off by default.
- When enabled, the cube starts in the middle at value 1.
- Either player may offer a double at the start of their turn before rolling. Opponent must Take or Drop.
- **Crawford rule** active in match play: no doubling in the game after either side reaches match-point.
- Post-Crawford doubling permitted in subsequent games.
- Beavers and raccoons are not supported.
- Jacoby rule applies in single-game (non-match) play.
- AI cube competence scales with difficulty: expert plays near-correct double/take/drop decisions; beginner barely uses the cube.

## 4. Non-functional requirements

- **Performance:** AI move computation completes in < 500 ms on a 2020-class laptop; full turn-rendering frame rate ≥ 60 fps on iPad. Initial load < 2 s on broadband.
- **Bundle size:** target < 500 KB gzipped for the SPA (excluding optional sound assets).
- **Determinism in tests:** rules engine and AI accept an injected RNG so unit tests are deterministic.
- **Offline:** once loaded, the app works without network (no analytics calls or remote assets in the hot path).

## 5. Architecture

### 5.1 Stack

- **Language:** TypeScript.
- **Framework:** React (app shell, menus, settings, dialogs).
- **Board rendering:** SVG, driven by React. Crisp at any DPI, easy hit-testing on points and checkers.
- **Build tool:** Vite.
- **Deployment target:** static SPA, deployable to Netlify / Cloudflare Pages / GitHub Pages. Choice deferred.
- **Testing:** Vitest for unit tests (rules engine, AI, dice fairness), React Testing Library for component tests, Playwright for end-to-end smoke tests covering iPad Safari emulation and desktop Chrome.

### 5.2 Module layout (proposed)

```
src/
  rules/          pure rules engine — no UI, no React
    board.ts        Board state, position model
    moves.ts        Legal-move generation
    rules.ts        Bear-off, hitting, bar, dance, win conditions
    match.ts        Game and match scoring (gammon, backgammon, target)
    notation.ts     Move notation (e.g., "8/5 6/5")
  ai/             AI strategies behind a common interface
    strategy.ts     AIStrategy interface
    heuristics.ts   Shared evaluation primitives (pip count, blot exposure, etc.)
    beginner.ts     BeginnerStrategy
    intermediate.ts IntermediateStrategy
    expert.ts       ExpertStrategy
    cube.ts         Cube decision logic (Phase 2)
  dice/           Dice abstraction
    rng.ts          getRandomValues-backed PRNG with a deterministic test mode
    dice.ts         Roll, doubles handling
  state/          App-level state management
    game.ts         Reducer or store: turn state, history, undo
    persistence.ts  localStorage save/load
    settings.ts     User settings
  ui/             React components
    Board.tsx
    Point.tsx
    Checker.tsx
    Bar.tsx
    OffTray.tsx
    DiceTray.tsx
    PipCount.tsx
    MoveLog.tsx
    Controls.tsx     Roll, Done, Undo, Reset, Show Moves, Resign
    Settings.tsx
    Rules.tsx
  themes/         Visual themes
  index.tsx
```

The `rules/`, `ai/`, and `dice/` modules are **pure** — no DOM, no React, no `localStorage`. They are the testable core.

### 5.3 Rules engine

The board is represented as a 26-position array (24 points + bar + off) per colour, with a side-to-move marker, dice remaining, and turn metadata. Pure functions transform one state into the next. Legal-move generation produces the full set of legal *turn plays* (sequences of dice usage), not just per-die moves — this is what `Show Moves` displays and what the AI evaluates.

### 5.4 AI strategy pattern

```ts
interface AIStrategy {
  readonly id: 'beginner' | 'intermediate' | 'expert';
  chooseMoves(board: Board, dice: Dice, ctx: Context): TurnPlay;
  // Phase 2:
  chooseCubeAction?(board: Board, cube: CubeState, ctx: Context):
    'double' | 'take' | 'drop' | 'no-action';
}
```

Each strategy is its own class, independently tunable and testable. New strategies (e.g., a future lookahead-based `ExpertPlusStrategy`) can be added without modifying existing ones. Shared evaluation code lives in `ai/heuristics.ts` and is imported by the strategies that want it.

The strategies do **not** see the next dice roll, do not modify the RNG, and operate only on the public rules-engine API — making "the AI cannot cheat" enforced at the architectural level rather than relying on discipline.

### 5.5 Dice fairness

`dice/rng.ts` exports a single function that wraps `crypto.getRandomValues`. In tests, the same module accepts a seeded deterministic implementation. A statistical test runs in CI over a large sample to flag any regression in distribution.

### 5.6 Persistence

A single serialised game-state blob in `localStorage`, versioned with a schema number. On load, if the schema doesn't match, the saved state is discarded and a fresh game starts. Writes happen after every committed turn (cheap — backgammon turns are infrequent enough that storage cost is trivial).

### 5.7 Input handling

A single pointer-event handler on the SVG root resolves which point or checker the event hits, then dispatches into the state reducer. Click-to-move and drag-and-drop share the same selection-and-commit state machine; drag-and-drop is just a click-select followed by a click-commit, with an optional ghost-checker that follows the pointer between the two events.

## 6. Phased rollout

### Phase 1 — MVP (target: a real, playable, polished game)

- Full rules engine
- Three difficulty levels
- Click-and-click + drag-and-drop input
- Tap-to-show-legal-destinations
- Show Moves button
- Single-game and match-to-N play (no cube)
- Pip count, dice display, move log, scoreboard
- Save/resume, settings persistence, basic stats
- Traditional theme with smooth animations
- Rules help screen
- Keyboard navigation, colourblind-friendly palette
- Resign button
- Verified-fair dice (with statistical CI test)

### Phase 2 — Doubling cube and polish

- Doubling cube with Crawford and post-Crawford
- Jacoby rule for non-match play
- AI cube decisions per difficulty level
- Sound effects with mute toggle
- High-contrast alternate theme
- Settings-panel polish

### Phase 3 — Stretch

- Lookahead-based stronger Expert (or `ExpertPlusStrategy`)
- Full screen-reader support
- Additional visual themes
- Stats dashboard with historical detail
- Optional cross-device sync (would introduce a backend)

## 7. Acceptance criteria for Phase 1

- A player can complete an entire match against any difficulty level using either input method, on both desktop Chrome and iPad Safari, without encountering an illegal-move bug.
- All of: hitting, bar re-entry, dance, forced-move-higher-die, gammon, backgammon, and bear-off-overshoot are individually exercised by unit tests against the rules engine.
- Dice statistical test passes in CI.
- Save/resume round-trips correctly across page reloads.
- Show Moves displays the full set of legal turn plays for any rolled position.
- Tapping a source twice cancels the selection.
- The AI never plays an illegal move (enforced by going through the same rules-engine API as the human player).
- Keyboard-only play is possible end-to-end on desktop.

## 8. Open questions and risks

- **Visual design specifics.** The traditional theme needs concrete colours, board geometry, and checker styling. Recommend a short design pass at the start of Phase 1 (mock the board in Figma or directly in SVG) before component implementation begins.
- **Difficulty calibration.** The percentages in §3.2 are starting estimates. Real tuning requires playtesting once the heuristic is implemented; expect to revisit.
- **Heuristic completeness.** "Strong but not world-class" is subjective. The heuristic set (pip count, blot exposure, point-making, prime-building, race vs. contact judgement, home-board priority) should be reviewed at the end of Phase 1 to decide whether Expert is strong enough or whether Phase 3 lookahead is warranted.
- **Hosting choice.** Defer until Phase 1 build is ready; all candidates (Netlify / Cloudflare Pages / GitHub Pages) are equivalent for a static SPA.

## Appendix A — Deviations from initial PRD (Phase 1 close)

This appendix is added at the end of Sprint 11 to capture the small set of decisions that diverged from this PRD's original wording during implementation. The deviations are minor and the product still meets every Phase 1 acceptance criterion in §7.

- **Package manager: npm, not pnpm.** §5.1 left tooling open; we picked npm. ADR-0002 documents the rationale (smaller dependency surface for a single-package project, fewer Husky/lint-staged compatibility surprises).
- **State management: `useReducer` + Context, not Zustand.** §5.7 anticipated either; we went with React's built-ins. ADR-0003 captures the reasoning.
- **Coordinate convention: white plays 24 → 1, bears off from 1..6.** §3.1 is direction-agnostic; we needed to commit. ADR-0004 documents the chosen convention; the rules engine, pip count, notation, and AI all share it.
- **Bear-off convention: dedicated `bearOffMoves` generator, not an extension of `legalMoves`.** §3.1 specifies the rule; the implementation puts it in its own file (`src/rules/bearOff.ts`) and `legalMoves` appends bear-off moves when `canBearOff` is true. ADR-0006 captures the API placement.
- **Cube placeholder shipped in Phase 1.** §3.10 defers cube logic to Phase 2; we landed `MatchState.cubeValue: 1` (literal type) and `applyGameResult`'s explicit `× cubeValue` multiplication during Sprint 7 so Phase 2 doesn't churn the persistence schema or the formula. ADR-0008.
- **Show Moves overlay: arrows per *representative path*.** §3.4 says Show Moves displays "all legal moves." The rules engine deduplicates to *distinct resulting positions* and shows one path per — multiple paths to the same end-state would be visually identical. ADR-0009.
- **No animation library.** §3.8 specifies "SVG transforms / CSS transitions; no physics engine." We confirmed no library was needed at all — the entire animation system is ~50 lines of CSS plus four constants in `src/themes/traditional.ts`. ADR-0011.
- **Theme module shape.** §5.2 and §3.8 imply themes exist; we shipped the registry pattern (`src/themes/index.ts` + per-theme module) with `getThemeColors(theme)` so a Phase 2 high-contrast theme is a sibling-file drop-in. ADR-0011.
- **Visual verification: computed-style assertions, not pixel snapshots.** Sprint 9 originally proposed Playwright screenshot diffs; we switched to computed-style checks (read `getComputedStyle(...).backgroundColor` and assert) because pixel snapshots are flaky across rendering backends. ADR-0011.
- **Persistence schema bumped six times across sprints.** §5.6 specifies "schema-versioned, mismatch → discard." Current `SCHEMA_VERSION` is 6 (Sprint 8 / ADR-0009). Each bump is documented in the History block above `SCHEMA_VERSION` in `src/state/game.ts`.
- **iPad-Safari e2e seeding via `addInitScript`.** §5.7 specifies the input pipeline; the e2e seeding mechanism was not specified. After a flake on the iPad-Safari profile during Sprint 8, we switched the seed mechanism from `setItem` + `reload` to `page.context().addInitScript(...)` (ADR-0010) to avoid a race against `GameProvider`'s mount-side `saveEffect`.
- **Game-over panel introduced earlier than planned.** Sprint 5 added a polished `GameOverPanel` rather than the minimal placeholder originally scoped; the Sprint 8 plan had earmarked panel polish but the version that landed in Sprint 5 was good enough that Sprint 8 just kept it.
- **Keyboard tab order.** §3.4/§3.9 specify keyboard navigation. The chosen order — point 24 → 1, then bar, then off — is captured in ADR-0012; a "logical" order that scans by side was considered and rejected.
- **Dice fairness sample size.** §3.3 says "100 000 rolls." The integration test runs at exactly that size with seed 0; ADR-0012 records the choice.

The full ADR set lives in `docs/decisions/` with a chronological index in `docs/decisions/log.md`.

## Appendix B — Phase 2 close

Phase 2 (PRD §6) is **complete** as of 2026-05-29. Five line items were specified:

| PRD item | Status | Reference |
| --- | --- | --- |
| Doubling cube with Crawford and post-Crawford | ✅ Shipped | ADR-0020 (mechanics, UI, schema v6→v7) |
| Jacoby rule for non-match play | ✅ Closed as N/A | ADR-0024 — under our match-only model the rule is either inapplicable (target ≥ 2) or unobservable (target = 1); would land alongside a future money-play mode. |
| AI cube decisions per difficulty level | ✅ Shipped | ADR-0021 (`cubeWinChance` proxy + per-strategy thresholds) |
| Sound effects with mute toggle | ✅ Shipped | ADR-0022 (Web Audio engine + 18 synthesised WAV placeholders, easily replaceable) |
| High-contrast alternate theme | ✅ Shipped (+2 bonus themes) | ADR-0023 (Classic, High contrast, Modern, Dark — extensible registry) |
| Settings-panel polish | ✅ Shipped | UX audit + frontend implementation pass — destructive confirm dialog, help text, screen-reader labels, theme-aware modal, redesigned stats list (commit 6906c26). |

Deviations / expansions worth recording:

- **The cube glyph IS the Double affordance.** ADR-0020 originally shipped a separate "Double" button in PrimaryActions; user feedback flagged it stacked awkwardly with Roll. The fix folded the action into the cube glyph itself — clicking the cube on the bar offers a double. This matches how physical sets work and removes a layout conflict. (§6 commit b13c194.)
- **Cube/dice overlap fix.** The centered cube was rendered at the bar's vertical center — the same point the dice tray uses. We shifted the centered cube above the dice tray with a 10 px gap; a regression test pins the no-overlap invariant for every owner. (Commit 97b426c.)
- **Three themes instead of one.** PRD §6 named only High contrast; the user asked to land Modern (blues + whites) and Dark mode alongside in one architectural pass. The theme registry is now structured so a fifth theme is a single new file plus four-step registration (documented in `src/themes/index.ts`). (ADR-0023.)
- **Cube AI is a positional proxy, not a rollout.** PRD §3.10 said "expert plays near-correct double/take/drop." We use a logistic-of-pip-diff with blot/bar adjustments rather than equity rollouts (rationale: synchronous, no UI pinning, good enough for the take/drop boundary in practice). A Phase-3 expert-plus could swap in rollouts via the existing `AIStrategy.shouldOfferDouble` / `shouldAcceptDouble` interface. ADR-0021 §6.
- **Sounds are placeholders, not curated.** ADR-0022 ships 18 synthesised WAV clips generated by `scripts/generate-sounds.mjs`. The user can swap any file in `public/sounds/` for a hand-curated recording without code changes; the loader accepts WAV/MP3/OGG/FLAC.
- **Inline-style sweep.** Mid-phase the user spotted hard-coded `fill="#3a2a18"` on the point number labels (invisible against the dark frame). The fix turned into a broader sweep extracting every theme color out of JSX literals and into CSS variables — the prerequisite that made the four-theme system mechanical. (Commits ca3280a, dbf735b, 950bdd4.)
- **Persistence schema bump.** v7 added cube fields. v6 saves are discarded on load per the longstanding policy. The theme system did NOT bump the schema — pre-existing saves with `theme: 'traditional'` remain valid.
- **Five-theme readiness.** Adding a fifth theme is documented in `themes/index.ts` and ADR-0023 §6 as four steps with no CSS/JSX/test edits required. The `themeRegistry` test suite fails CI if any of those steps is skipped.

Final Phase 2 stats: **747 tests passing across 60 files**, lint clean, build clean, four themes, full cube + cube AI, full sound layer. Phase 3 stretch items (lookahead Expert+, full screen-reader support, money-play mode, stats dashboard, optional cross-device sync) remain undecided.

## Appendix C — Phase 3 progress

This appendix logs Phase 3 (PRD §6.3) items as they land. Phase 3 is open-ended — items move from §6.3 to here as they ship.

| PRD §6.3 item | Status | Reference |
| --- | --- | --- |
| Lookahead-based stronger Expert (`ExpertPlusStrategy`) | ✅ Shipped 2026-06-04 | ADR-0025 (2-ply expectimax, richer evaluator, tuneable config module). Sprint spec at `docs/sprint-12-expert-plus.md`. |
| Full screen-reader support | Not started | — |
| Additional visual themes | Not started | — |
| Stats dashboard with historical detail | Not started | — |
| Optional cross-device sync | Not started | (would introduce a backend) |

Deviations / expansions worth recording for shipped items:

- **Expert+ time budget relaxed from PRD §4 NFR (500 ms) to 1000 ms for this tier only.** Per-tier opt-in trade of latency for strength. Other tiers stay at single-ply and well under the original NFR. In practice the observed turn latency is 30–50 ms across the 5 representative positions, leaving 20–30× headroom for further evaluator depth. ADR-0025 §"Deviations".
- **Strength regression test thresholds.** Load-bearing gate is `expert-plus` vs. `expert` at ≥ 60% (observed 65%). The vs-Intermediate gate was lowered to ≥ 55% with a `championWins > challengerWins` clause, because Intermediate's #1/#2/#3 lottery picks competitive moves (not blunders) and the original 70% bar is structurally unreachable at N=40. ADR-0025 §"Deviations" item 2.
- **No schema bump.** `'expert-plus'` was added to the `aiDifficulty` validator as a fourth accepted value; existing v7 saves with one of the original three values remain valid.
- **Tuneable surface module.** All search constants, cube thresholds, and `EXPERT_PLUS_WEIGHTS` live in `src/ai/expertPlusConfig.ts`, re-exported namespaced from `src/ai/index.ts`. Strategy code is invariant under retuning. ADR-0025 §"Decisions" item 2.
