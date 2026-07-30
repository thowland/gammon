# Extending Gammon

Practical, opinionated walkthroughs for extending the codebase. Each section is a complete recipe you can follow without paging through the source.

For the conceptual overview, read [`architecture.md`](./architecture.md) first.

## How to add a new AI strategy

**See the dedicated guide: [`extending-ai-engines.md`](./extending-ai-engines.md).** It covers both flavours of engine in one place:

- **Tournament-only engines** — prototype against the existing tiers via `npm run tournament -- --load <path>`. Zero changes to the app or the persisted schema.
- **Built-in difficulty tiers** — appear in the settings UI, persist across sessions, get their own stats bucket.

A summary of the built-in tier path is preserved below for quick reference; the dedicated doc has the full recipe, the `AIStrategy` contract, common pitfalls, and the registry API reference.

The AI uses the Strategy pattern (CLAUDE.md invariant 3, ADR-0007). Adding a new built-in difficulty is a one-file addition plus three small edits.

1. **Pick an id and add it to the union.** Open `src/ai/strategy.ts` and widen `AIStrategyId`:

   ```ts
   export type AIStrategyId = 'beginner' | 'intermediate' | 'expert' | 'expert-plus' | 'my-tier';
   ```

   That single edit will trigger TypeScript errors across the codebase wherever the union is exhaustively switched on (`strategyById`, the settings panel, `applyGameResultToStats`, the reducer's `SetAIDifficulty` validator). The errors are your todo list. (Built-in ids are hyphenated — `expert-plus`, `my-tier` — so pick a hyphenated id for a new tier too.)

2. **Create `src/ai/myTier.ts`.** Use `expert.ts` as a model; it is the simplest non-trivial strategy.

   ```ts
   import type { TurnPlay } from '../rules/turnPlay';
   import type { AIStrategy, AIStrategyContext } from './strategy';
   import { EXPERT_WEIGHTS, evaluatePosition } from './heuristics';

   class MyTierStrategy implements AIStrategy {
     readonly id = 'my-tier' as const;
     readonly displayName = 'My Tier';

     chooseTurnPlay(legalPlays: ReadonlyArray<TurnPlay>, ctx: AIStrategyContext): TurnPlay {
       if (legalPlays.length === 0) {
         throw new Error('MyTierStrategy.chooseTurnPlay: legalPlays is empty');
       }
       if (legalPlays.length === 1) return legalPlays[0]!;

       // Your decision logic here. Must use ctx.rng for any randomness;
       // must NOT call any other RNG; must return a member of legalPlays.
       const ranked = legalPlays
         .map((play, i) => ({
           play,
           i,
           score: evaluatePosition(play.resultingBoard, ctx.side, EXPERT_WEIGHTS),
         }))
         .sort((a, b) => b.score - a.score || a.i - b.i);
       return ranked[0]!.play;
     }
   }

   export const myTierStrategy: AIStrategy = new MyTierStrategy();
   ```

   The architectural fences (CLAUDE.md invariant 2) are enforced automatically: ESLint blocks `react`, `react-dom`, and `../ui/*` imports from `src/ai/**`. Globals like `window`, `document`, `localStorage` are blocked too. The `chooseTurnPlay` signature gives you only what the rules engine has already enumerated.

3. **Register in `src/ai/index.ts`.** Add the import, the export, the `registerStrategy()` call, and the id to `ALL_STRATEGY_IDS`. `strategyById` delegates to the registry, so there is no switch to update:

   ```ts
   import { myTierStrategy } from './myTier';
   export { myTierStrategy } from './myTier';

   // ...near the bottom of the file, alongside the existing registrations:
   registerStrategy(myTierStrategy);

   export const ALL_STRATEGY_IDS: ReadonlyArray<AIStrategyId> = [
     'beginner',
     'intermediate',
     'expert',
     'expert-plus',
     'my-tier',
   ];
   ```

4. **Update the persistence shape gate.** `src/state/persistence.ts`'s `isPlainGameStateShape` checks `aiDifficulty` against the literal set:

   ```ts
   if (
     o.aiDifficulty !== 'beginner' &&
     o.aiDifficulty !== 'intermediate' &&
     o.aiDifficulty !== 'expert' &&
     o.aiDifficulty !== 'expert-plus' &&
     o.aiDifficulty !== 'my-tier'
   )
     return false;
   ```

   And the reducer's `SetAIDifficulty` branch (`src/state/game.ts` ~line 399). Bump `SCHEMA_VERSION` (N → N+1) and update its History block — old saves with the previous union don't break (the new id is just additionally accepted), but the convention is that any change to the persisted shape's literal types bumps the schema. Add a matching `MIGRATIONS` entry (ADR-0027) so prior-version saves carry forward instead of being discarded.

5. **Stats bucket.** `src/state/stats.ts`'s `Stats` type derives from `AIStrategyId` so it picks up `'my-tier'` automatically; `emptyStats()` adds the new bucket explicitly:

   ```ts
   return {
     beginner: zeroBucket(),
     intermediate: zeroBucket(),
     expert: zeroBucket(),
     'expert-plus': zeroBucket(),
     'my-tier': zeroBucket(),
   };
   ```

6. **Settings UI.** `src/ui/SettingsPanel.tsx` renders the difficulty choices from `ALL_STRATEGY_IDS` — you only need to make sure the display name is meaningful (`displayName: 'My Tier'`).

7. **Tests.** Two flavours, both required:
   - **Deterministic-with-seeded-RNG test** in `tests/unit/strategy.test.ts` (or a new `myTier.test.ts`):

     ```ts
     it('myTier picks the highest-scoring play deterministically under a seeded RNG', () => {
       const ctx = {
         board,
         side: 'white' as const,
         dice: { d1: 3, d2: 1 } as const,
         rng: seededRng(42),
       };
       const plays = legalTurnPlays(board, 'white', { d1: 3, d2: 1 });
       const choice1 = myTierStrategy.chooseTurnPlay(plays, ctx);
       const choice2 = myTierStrategy.chooseTurnPlay(plays, { ...ctx, rng: seededRng(42) });
       expect(choice1).toBe(choice2); // identity, since both seeded the same
     });
     ```

   - **Property-based legality test** — sample random boards × random dice, confirm the chosen play is a member of `legalPlays`:

     ```ts
     it('always returns a play from legalPlays', () => {
       for (let seed = 0; seed < 200; seed++) {
         const rng = seededRng(seed);
         const dice = rollDice(rng);
         const plays = legalTurnPlays(initialBoard(), 'white', dice);
         if (plays.length === 0) continue;
         const choice = myTierStrategy.chooseTurnPlay(plays, {
           board: initialBoard(),
           side: 'white',
           dice,
           rng,
         });
         expect(plays).toContain(choice);
       }
     });
     ```

## How to add a new theme

Themes are plain-data modules under `src/themes/`. Four themes ship today — `traditional`, `high-contrast`, `modern`, and `dark` (ADR-0023) — and the registry is set up so each additional sibling is a four-edit drop-in. The recipe below is illustrated with `high-contrast` (the second theme added); follow the same steps for a fifth.

1. **Create `src/themes/highContrast.ts`.** Mirror the shape of `traditional.ts`:

   ```ts
   import type { ThemeColors } from './traditional';

   export const highContrastColors: ThemeColors = {
     background: { start: '#000000', end: '#000000' },
     frame: { light: '#444', mid: '#222', dark: '#000' },
     surface: { light: '#fff', dark: '#bbb' },
     point: {
       lightTop: '#ffffff',
       lightBottom: '#dddddd',
       darkTop: '#222222',
       darkBottom: '#000000',
       numberLabel: '#000000',
     },
     bar: { start: '#222', mid: '#111', end: '#000' },
     checker: {
       white: { highlight: '#ffffff', mid: '#dddddd', shadow: '#888', rim: '#444', label: '#000' },
       black: { highlight: '#444', mid: '#222', shadow: '#000', rim: '#000', label: '#fff' },
     },
     offTray: { start: '#444', mid: '#222', end: '#000', inner: '#111' },
     accent: {
       selection: '#ffff00',
       legalTarget: '#00ff88',
       turnGlowHuman: '#88ddff',
       turnGlowAi: '#ff88aa',
     },
     dice: { start: '#fff', end: '#ddd', pip: '#000', border: '#000' },
   };
   ```

2. **Register in `src/themes/index.ts`.** The registry is a `THEMES` record keyed by the `Settings.theme` id (not a `switch`); `getThemeColors` is a one-line lookup. Add the palette to `THEMES` and a label to `THEME_LABELS`:

   ```ts
   import { highContrastColors } from './highContrast';

   export const THEMES: Readonly<Record<Theme, ThemeColors>> = {
     traditional: traditionalColors,
     'high-contrast': highContrastColors,
     modern: modernColors,
     dark: darkColors,
   };

   export const THEME_LABELS: Readonly<Record<Theme, string>> = {
     traditional: 'Classic',
     'high-contrast': 'High contrast',
     modern: 'Modern',
     dark: 'Dark',
   };

   // getThemeColors just indexes the record:
   export function getThemeColors(theme: Theme): ThemeColors {
     return THEMES[theme];
   }
   ```

3. **Widen `Settings.theme` in `src/state/settings.ts`.**

   ```ts
   export type Theme = 'traditional' | 'high-contrast' | 'modern' | 'dark';
   ```

   Update `isSettings` to accept the new value:

   ```ts
   if (
     o.theme !== 'traditional' &&
     o.theme !== 'high-contrast' &&
     o.theme !== 'modern' &&
     o.theme !== 'dark'
   )
     return false;
   ```

   Update the reducer's `SetSetting` branch in `src/state/game.ts` for the same widened check. Bump `SCHEMA_VERSION` (N → N+1), add a History entry, and add a matching `MIGRATIONS` entry (ADR-0027) so existing saves carry forward.

4. **Add the theme option to `SettingsPanel.tsx`.** The component renders a `<select>` (or a radio group); add the new `<option value="high-contrast">High contrast</option>`.

5. **Verify contrast.** Add a test in `tests/unit/themes.test.ts` (or a sibling) that asserts the WCAG-AA-non-text 3.0:1 minimum on every adjacent meaningful colour pair under both `deuteranopia` and `protanopia` simulation:

   ```ts
   import { contrastUnderColourblind } from '../../src/themes/contrast';
   import { highContrastColors } from '../../src/themes/highContrast';

   it('high-contrast theme: adjacent point colours stay distinct under deuteranopia', () => {
     const { lightTop, darkTop } = highContrastColors.point;
     expect(contrastUnderColourblind(lightTop, darkTop, 'deuteranopia')).toBeGreaterThanOrEqual(
       3.0
     );
   });
   ```

The traditional palette already passes the same test under both colourblind types.

## How to extend the rules engine for a variant

Worked example: **the doubling cube** — shipped in Phase 2 (ADR-0020), opt-in via `Settings.cubeEnabled`. It was built as an additive change rather than a churn-the-rules-engine refactor; the same shape below is how you would add a further variant. What landed:

- `src/rules/match.ts` — `MatchState.cubeValue` is the widened `CubeValue = 1 | 2 | 4 | 8 | 16 | 32 | 64`, alongside `cubeOwner`, `pendingOffer`, `isCrawfordGame`, and `postCrawford`.
- `applyGameResult(match, result)` multiplies by `cubeValue`, so the cube pays off without touching the fold formula.

How it was assembled (and the template for the next variant):

1. **Widen the cube value type.** `src/rules/match.ts`:

   ```ts
   export type CubeValue = 1 | 2 | 4 | 8 | 16 | 32 | 64;
   ```

   Existing TypeScript callers compile unchanged because the new union is a superset.

2. **Add the cube-owner and Crawford fields.** A real cube has an owner (the side holding it after taking a double) plus Crawford tracking. The shipped `MatchState` is:

   ```ts
   export interface MatchState {
     readonly target: number;
     readonly score: MatchScore;
     readonly cubeValue: CubeValue;
     readonly cubeOwner: 'center' | Side; // 'center' = unclaimed; either side may double
     readonly pendingOffer: CubeOffer | null; // a double awaiting Take/Drop
     readonly isCrawfordGame: boolean; // no doubling during the Crawford game
     readonly postCrawford: boolean; // doubling re-enabled after it
   }
   ```

3. **Cube actions in the reducer.** `src/state/game.ts` adds:

   ```ts
   | { type: 'OfferDouble' }    // dispatched at start of a side's turn before RollDice
   | { type: 'AcceptDouble' }
   | { type: 'DropDouble' }
   ```

   The reducer routes these through the legality helpers in `match.ts` (`canOfferDouble`, `offerDouble`, `acceptDouble`, `dropDouble`). ADR-0008 explains the gating timing pattern (mid-match changes are rejected); the same approach applies to OfferDouble (rejected when the cube is owned by the opposite side or during Crawford).

4. **Strategy extension.** `AIStrategy` grew two required cube-decision methods returning booleans (ADR-0021):

   ```ts
   interface AIStrategy {
     readonly id: string;
     readonly displayName: string;
     chooseTurnPlay(legalPlays: ReadonlyArray<TurnPlay>, ctx: AIStrategyContext): TurnPlay;
     shouldOfferDouble(ctx: AICubeContext): boolean;
     shouldAcceptDouble(ctx: AICubeContext): boolean;
   }
   ```

   Each strategy implements them independently, backed by a `cubeWinChance` proxy in `heuristics.ts`. The AI driver in `GameProvider` calls `shouldOfferDouble` at the top of the AI's turn before rolling, and `shouldAcceptDouble` when responding to a human offer.

5. **Persistence schema bump.** `cubeOwner`, `pendingOffer`, `isCrawfordGame`, `postCrawford`, and the widened `cubeValue` are new persisted fields, added at schema v7. Bump `SCHEMA_VERSION` and add a `MIGRATIONS` entry (ADR-0027) so in-progress matches survive the update rather than being discarded.

6. **Tests.** Add `tests/unit/cube.test.ts` covering: offer-double timing, accept-double cube transfer, drop-double scoring, Crawford suppression, post-Crawford allowance, Jacoby in non-match. The fixture set in `tests/fixtures/positions.ts` is the right place to add cube-relevant boards.

The same pattern — additive types, additive actions, additive strategy method — applies to other variants (Hyper-gammon, Nack-gammon). The rules engine's pure-module discipline keeps each variant scoped to a few well-known files.

## How to add a new UI component

Concrete pattern, modelled on the Sprint 8 `MoveLog`, `Scoreboard`, and `PipCount` components.

1. **File location.** `src/ui/<Name>.tsx`. Pure presentation reads from `useGameState()`; commands dispatch via `useGameDispatch()`. Don't reach into `localStorage` or `window` from a component — the `GameProvider` handles persistence.

2. **Skeleton.** Functional component, named export, explicit `ReactElement` return type:

   ```tsx
   import { type ReactElement } from 'react';
   import { useGameState } from './GameProvider';

   export function PipCount(): ReactElement {
     const { board, settings } = useGameState();
     if (!settings.pipCountVisible) return <></>;
     return (
       <div className="pip-count" data-testid="pip-count">
         {/* render */}
       </div>
     );
   }
   ```

   Use `data-testid` on outermost wrappers and any element a test or e2e spec needs to find. The naming convention is kebab-case matching the component name (`pip-count`, `move-log`, `scoreboard`).

3. **Accessibility.** Buttons get a label (`aria-label` if the visual label isn't text). Dialogs use the `useFocusTrap` hook from `src/ui/useFocusTrap.ts` and an `aria-modal` attribute. Icon-only buttons need `aria-label`. Run `npm run lint` — `eslint-plugin-jsx-a11y` catches most issues.

4. **Component test.** Add `tests/component/<Name>.test.tsx`. Render in a `<GameProvider initialState={...}>` with seeded state via `withRolledDice` (`tests/fixtures/state.ts`) when you need rolled dice. Assert via `screen.getByTestId(...)` or `screen.getByRole(...)`. Example pattern:

   ```tsx
   import { render, screen } from '@testing-library/react';
   import userEvent from '@testing-library/user-event';
   import { GameProvider } from '../../src/ui/GameProvider';
   import { initialGameState } from '../../src/state/game';
   import { PipCount } from '../../src/ui/PipCount';

   it('renders both pip counts when enabled', () => {
     render(
       <GameProvider initialState={initialGameState()} storage={null}>
         <PipCount />
       </GameProvider>
     );
     expect(screen.getByTestId('pip-count')).toBeInTheDocument();
     // 167-167 is the standard starting pip count.
     expect(screen.getByText(/167/)).toBeInTheDocument();
   });
   ```

5. **Visual verification.** Use **computed-style assertions**, not pixel snapshots (ADR-0011). `tests/component/VisualTheme.test.tsx` shows the pattern: render the component, query for an element, read `getComputedStyle(...).backgroundColor`, assert against the expected hex/rgb.

## How to add a new rule (e.g., Crawford)

The Crawford rule says: in match play, no doubling is allowed in the game immediately after either side reaches match-point. This is a small example that touches three layers cleanly.

1. **Match state.** Add `crawford: boolean` to `MatchState` in `src/rules/match.ts`. Update `newMatch` to default `false`.

2. **`applyGameResult` sets the flag.** When folding a result that puts the winner at `target - 1` (one away), set `crawford: true` on the returned state. When the next game finishes, set it back to `false`.

3. **Reducer enforcement.** The `OfferDouble` reducer branch (Phase 2) refuses when `state.match.crawford === true`. ADR-0008's gating pattern (reject when mid-state) is the model.

4. **Tests.** Add `tests/unit/crawford.test.ts`. Build a `MatchState` at `target - 1`, apply a finished `GameResult`, assert `crawford === true`. Apply another, assert it's back to `false`. In the reducer test, dispatch `OfferDouble` during Crawford and assert it's a no-op.

5. **UI.** The settings panel exposes a checkbox to enable/disable cube + Crawford as a unit (the PRD §3.10 pairs them).

The same touchpoints — `rules/match.ts`, `state/game.ts`, `tests/unit/<rule>.test.ts`, optional UI surface — fit any rule variant.

## How to bump the persistence schema

The schema version is `SCHEMA_VERSION` in `src/state/game.ts` (currently 8). Bump it whenever you change the on-disk shape of `GameState`.

**Process:**

1. **Bump the integer.** Increment `SCHEMA_VERSION`. The literal type `typeof SCHEMA_VERSION` is part of `GameState`, so TypeScript will surface every place it's read.

2. **Update the History comment.** The block above `SCHEMA_VERSION` lists each version's additions. Add a new entry summarising what changed.

3. **Update the shape gate.** `isPlainGameStateShape` in `src/state/persistence.ts` does a lightweight structural check. Add validators for any new fields. The schema-version check is the primary compatibility gate, but the shape check defends against weird blobs from a prior app on the same origin.

4. **Add a migration (ADR-0027).** Add an entry to `MIGRATIONS` in `src/state/persistence.ts` keyed by the version you're upgrading _from_ (i.e. `<n-1>`), returning the blob with `schemaVersion` set to `<n>` and any new fields filled with sensible defaults. `loadGame` chains these from the saved version up to the current one, so a player's in-progress match survives the update instead of being wiped. Own only the shape _delta_ — the post-migration shape gate still validates the whole, so a bad migration fails closed (discard) rather than loading garbage.

5. **What happens to old saves on load.** `loadGame` returns `null` (⇒ the provider falls back to `initialGameState()`) for any of: missing key, invalid JSON, a _newer_ `schemaVersion` than this build understands, a version with **no migration path** (a gap in the `MIGRATIONS` chain), or a blob that fails the shape gate after migration. When there _is_ a complete migration path, the save is upgraded and loaded. Deliberately omit a `MIGRATIONS` entry only when you _want_ old saves discarded (e.g. a pre-release shape you don't care to preserve).

6. **Test.** `tests/integration/persistence.test.ts` covers round-trip, discard-on-version-mismatch, and forward migration. Add a test that a `{ schemaVersion: <n-1>, ... }` blob migrates and loads with the new field defaulted (and, if you intend to discard instead, that it returns `null`).

## How to add a new e2e test

E2E tests live in `tests/e2e/` and run on both `desktop-chrome` and `ipad-safari` profiles automatically. Use `seedState` (defined per spec; the canonical implementation is in `tests/e2e/board.spec.ts`) to start from a known position rather than rolling random dice in production.

1. **File.** Create `tests/e2e/myFeature.spec.ts`. Import `test` and `expect` from `@playwright/test`.

2. **Seed via `addInitScript`.** Copy the `seedState` helper from `board.spec.ts` (it's intentionally per-file rather than a shared module — each test customises the seed shape). The helper writes a `GameState` blob to `localStorage` via `page.context().addInitScript(...)` so the seed is in place before the page's own scripts run, avoiding the race documented in ADR-0010.

   ```ts
   await seedState(page, { d1: 3, d2: 1, side: 'white' });
   await page.goto('/');
   ```

3. **Find elements via `data-testid`.** The conventions:
   - `point-N` — point N (1..24).
   - `point-bar-white` / `point-bar-black` — bar.
   - `point-off-white` / `point-off-black` — off-tray.
   - `dice-tray`, `roll-button`, `done-button`, `undo-button`, `reset-button`, `show-moves-button`, `resign-button`.
   - `pip-count`, `scoreboard`, `move-log`.
   - `settings-panel`, `rules-help`, `resign-dialog`, `game-over-panel`.

   Use `page.getByTestId('point-6')` rather than CSS selectors that bind to layout details.

4. **Pointer interaction.** Use `page.locator(...).click()` for taps. For drag-and-drop on webkit, use `mouse.move` / `mouse.down` / `mouse.up` rather than `dragTo()` — we use pointer events, not native HTML5 DnD (ADR-0010 follow-up note).

5. **Run on one profile during development.** During iteration:

   ```bash
   npx playwright test tests/e2e/myFeature.spec.ts --project=ipad-safari
   ```

   Headed mode for debugging:

   ```bash
   npx playwright test tests/e2e/myFeature.spec.ts --project=desktop-chrome --headed
   ```

   For the full suite (both profiles): `npm run test:e2e`.

6. **Assertion style.** Prefer `await expect(locator).toHaveText(...)` over reading text and asserting in JS — Playwright's auto-retrying matchers wait for the element to settle and produce better failure messages.

The `sprint8.spec.ts` and `match.spec.ts` files have rich examples of the seed → goto → interact → assert pattern; copy whichever feels closest to what you're testing.

## A note on lint and the Pre-commit hook

`npm run lint` runs ESLint and Prettier in check mode. Prettier covers `*.md` so this guide's own formatting is enforced. The Husky pre-commit hook runs lint-staged (auto-fix on touched files) plus `npm run typecheck`. If a commit fails the hook, fix the underlying issue and re-stage; do not bypass with `--no-verify`.

The strict pure-modules rules in `eslint.config.js` block React imports from `src/rules/`, `src/ai/`, `src/dice/`, `src/state/`. If you legitimately need a UI-only helper from one of those folders, you've conflated layers — either move the helper to `src/ui/` or rethink why a pure module wants it.
