import { test, expect, type Page } from '@playwright/test';

/**
 * E2E: load -> (optionally seed state) -> click-and-click move
 * -> reload (state persists) -> drag-and-drop move (lands on the right
 * point) -> illegal-move tests (Sprint 3) -> bar entry tests (Sprint 3).
 *
 * Runs on both the desktop-chrome and ipad-safari (webkit) Playwright
 * profiles. Drag-and-drop on webkit needs `mouse.move` / `mouse.down` /
 * `mouse.up` rather than `dragTo()` because we use pointer events
 * exclusively (per CLAUDE.md invariant 4).
 *
 * Sprint 3 changed move acceptance: the rules engine now rejects
 * illegal moves at the reducer level, so e2e tests can no longer
 * assume the random-rolled dice are compatible with whichever move
 * they want to make. Tests that perform moves seed an initial state
 * (with known dice) into localStorage before reloading the page; the
 * GameProvider's persistence path picks that up and skips its
 * default-state initialiser. See `seedState` below for the precise
 * wait-for-saveGame-effect dance that prevents a race against the
 * provider's mount-side persistence write.
 */

const STORAGE_KEY = 'gammon:gameState';
const SCHEMA_VERSION = 8;

interface PointShape {
  count: number;
  side: 'white' | 'black' | null;
}

function emptyPoints(): PointShape[] {
  return Array.from({ length: 25 }, () => ({ count: 0, side: null }));
}

function startingPoints(): PointShape[] {
  const pts = emptyPoints();
  // White
  pts[24] = { count: 2, side: 'white' };
  pts[13] = { count: 5, side: 'white' };
  pts[8] = { count: 3, side: 'white' };
  pts[6] = { count: 5, side: 'white' };
  // Black
  pts[1] = { count: 2, side: 'black' };
  pts[12] = { count: 5, side: 'black' };
  pts[17] = { count: 3, side: 'black' };
  pts[19] = { count: 5, side: 'black' };
  return pts;
}

interface SeedOpts {
  readonly d1?: 1 | 2 | 3 | 4 | 5 | 6;
  readonly d2?: 1 | 2 | 3 | 4 | 5 | 6;
  readonly side?: 'white' | 'black';
  /** When set, replaces the default starting points. */
  readonly points?: PointShape[];
  readonly bar?: { white: number; black: number };
  readonly off?: { white: number; black: number };
  /** Sprint 7: match target (default 7). */
  readonly matchTarget?: number;
  /** Sprint 7: starting match score (default 0-0). */
  readonly matchScore?: { white: number; black: number };
}

async function seedState(page: Page, opts: SeedOpts = {}): Promise<void> {
  const board = {
    points: opts.points ?? startingPoints(),
    bar: opts.bar ?? { white: 0, black: 0 },
    off: opts.off ?? { white: 0, black: 0 },
  };
  const hasDice = opts.d1 !== undefined && opts.d2 !== undefined;
  const diceRemaining = hasDice
    ? opts.d1 === opts.d2
      ? [opts.d1, opts.d1, opts.d1, opts.d1]
      : [opts.d1, opts.d2]
    : [];
  const state = {
    schemaVersion: SCHEMA_VERSION,
    board,
    sideToMove: opts.side ?? 'white',
    dice: hasDice ? { d1: opts.d1, d2: opts.d2 } : null,
    diceRemaining,
    selection: null,
    lastTurnDanced: null,
    gameResult: null,
    turnSnapshots: hasDice ? [{ board, diceRemaining }] : [],
    humanSide: 'white',
    aiDifficulty: 'beginner',
    match: {
      target: opts.matchTarget ?? 7,
      score: opts.matchScore ?? { white: 0, black: 0 },
      cubeValue: 1 as const,
      cubeOwner: 'center' as const,
      pendingOffer: null,
      isCrawfordGame: false,
      postCrawford: false,
    },
    settings: {
      pipCountVisible: true,
      moveLogVisible: true,
      soundEnabled: false,
      cubeEnabled: false,
      speedPlayEnabled: false,
      theme: 'traditional',
    },
    stats: {
      beginner: { gamesPlayed: 0, gamesWon: 0, pointsForHuman: 0, pointsForAI: 0 },
      intermediate: { gamesPlayed: 0, gamesWon: 0, pointsForHuman: 0, pointsForAI: 0 },
      expert: { gamesPlayed: 0, gamesWon: 0, pointsForHuman: 0, pointsForAI: 0 },
      'expert-plus': { gamesPlayed: 0, gamesWon: 0, pointsForHuman: 0, pointsForAI: 0 },
    },
    moveLog: [],
    previousDice: null,
    turnMoves: [],
    turnHits: [],
  };
  const blob = JSON.stringify(state);
  // Sprint 8 stability fix: write the seed via `addInitScript` instead of
  // `setItem` + `reload`. `addInitScript` runs in the page context BEFORE
  // any of the app's own scripts execute on the next navigation, so the
  // GameProvider's synchronous `useReducer` initializer reads the seed
  // we set — no race against the provider's mount-side `saveEffect`.
  // The previous setItem-then-reload pattern was flaky on the
  // ipad-safari profile under parallel-worker load: the provider's
  // saveEffect could re-fire (overwriting our seed with
  // `initialGameState`) between our `setItem` and the new page's
  // `init()`. See ADR-0010 for the full diagnosis.
  // Seed once-per-tab via sessionStorage gate. The script runs on every
  // navigation in this context but only writes the seed on the first
  // navigation after seedState was called; subsequent reloads (used by
  // persistence tests) preserve the live state.
  const seedToken = '__seed_' + Math.random().toString(36).slice(2);
  await page.context().addInitScript(
    ({ key, value, gate }) => {
      if (!window.sessionStorage.getItem(gate)) {
        window.localStorage.setItem(key, value);
        window.sessionStorage.setItem(gate, '1');
      }
    },
    { key: STORAGE_KEY, value: blob, gate: seedToken }
  );
  await page.goto('/');
  await expect(page.getByTestId('board-svg')).toBeVisible();
  if (opts.d1 !== undefined && opts.d2 !== undefined) {
    await expect(page.getByTestId('die-1')).toHaveAttribute('data-die-value', String(opts.d1));
    await expect(page.getByTestId('die-2')).toHaveAttribute('data-die-value', String(opts.d2));
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  // Clear any persisted state from a previous run on the same browser
  // profile so each test starts fresh.
  await page.evaluate((key) => window.localStorage.removeItem(key), STORAGE_KEY);
  await page.reload();
});

test('initial board renders with 15+15 starting checkers', async ({ page }) => {
  await expect(page).toHaveTitle('Gammon');
  await expect(page.getByTestId('board-svg')).toBeVisible();
  await expect(page.getByTestId('checker-white')).toHaveCount(15);
  await expect(page.getByTestId('checker-black')).toHaveCount(15);
});

test('roll updates the dice display', async ({ page }) => {
  // ADR-0014: dice render nothing while `dice === null`. After Roll
  // is clicked, die-1 / die-2 appear with their rolled values.
  await expect(page.getByTestId('die-1')).toHaveCount(0);
  await page.getByTestId('roll-button').click();
  await expect(page.getByTestId('die-1')).toHaveAttribute('data-die-value', /^[1-6]$/);
  await expect(page.getByTestId('die-2')).toHaveAttribute('data-die-value', /^[1-6]$/);
});

test('click-and-click moves a checker and persists across reload', async ({ page }) => {
  // Seed with dice (1, 4) so 24 -> 23 (die 1) is a legal white move.
  await seedState(page, { d1: 1, d2: 4 });

  const source = page.getByTestId('hit-24');
  const dest = page.getByTestId('hit-23');

  await source.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await source.dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  await dest.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await dest.dispatchEvent('pointerup', { button: 0, pointerId: 1 });

  const whitesAt23 = page.locator('[data-checker-side="white"][data-position="23"]');
  await expect(whitesAt23).toHaveCount(1);

  await page.reload();
  const whitesAt23AfterReload = page.locator('[data-checker-side="white"][data-position="23"]');
  await expect(whitesAt23AfterReload).toHaveCount(1);
});

test('drag-and-drop moves a checker to the dropped position', async ({ page }) => {
  // 13 -> 7 (die 6) is a legal white move; we seed dice (6, 5).
  await seedState(page, { d1: 6, d2: 5 });

  const source = page.getByTestId('hit-13');
  const dest = page.getByTestId('hit-7');
  const sourceBox = await source.boundingBox();
  const destBox = await dest.boundingBox();
  if (!sourceBox || !destBox) throw new Error('Hit-area locators returned no bounding box');

  const sourceCx = sourceBox.x + sourceBox.width / 2;
  const sourceCy = sourceBox.y + sourceBox.height / 2;
  const destCx = destBox.x + destBox.width / 2;
  const destCy = destBox.y + destBox.height / 2;

  await source.dispatchEvent('pointerdown', {
    button: 0,
    pointerId: 1,
    pointerType: 'mouse',
    clientX: sourceCx,
    clientY: sourceCy,
  });
  await source.dispatchEvent('pointermove', {
    pointerId: 1,
    pointerType: 'mouse',
    clientX: sourceCx + 30,
    clientY: sourceCy + 10,
  });
  await dest.dispatchEvent('pointermove', {
    pointerId: 1,
    pointerType: 'mouse',
    clientX: destCx,
    clientY: destCy,
  });
  await dest.dispatchEvent('pointerup', {
    button: 0,
    pointerId: 1,
    pointerType: 'mouse',
    clientX: destCx,
    clientY: destCy,
  });

  const whitesAt7 = page.locator('[data-checker-side="white"][data-position="7"]');
  await expect(whitesAt7).toHaveCount(1);
  const whitesAt13 = page.locator('[data-checker-side="white"][data-position="13"]');
  await expect(whitesAt13).toHaveCount(4);
});

test('clicking the dice tray ends the turn when no legal play remains', async ({ page }) => {
  // Seed dice rolled but diceRemaining empty, so canExtendTurn is
  // false → the dice tray is the alternate end-turn target. Click it
  // and confirm the turn handed off (sideToMove flips off white).
  await seedState(page, { d1: 1, d2: 2 });
  // Override diceRemaining so all dice register as already-played.
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('gammon:gameState') as string);
    raw.diceRemaining = [];
    localStorage.setItem('gammon:gameState', JSON.stringify(raw));
  });
  await page.reload();
  await page.waitForSelector('[data-testid="board-svg"]');

  await expect(page.getByTestId('dice-click-hit')).toHaveAttribute('data-action', 'end-turn');
  await expect(page.getByTestId('dice-action-ring')).toBeVisible();

  await page.getByTestId('dice-click-hit').click();
  await expect
    .poll(async () => {
      const raw = await page.evaluate(() => localStorage.getItem('gammon:gameState'));
      return raw ? JSON.parse(raw).sideToMove : null;
    })
    .not.toBe('white');
});

test('clicking the stale opponent dice rolls a fresh pair (2026-05-11)', async ({ page }) => {
  // Seed a state where it's white's turn, dice is null, but
  // previousDice is set (i.e., the AI just finished). The stale dice
  // should be a click target for rolling. Disable AI auto-roll by
  // making the AI side dance through a closed board — easier: use
  // initial board with sideToMove='white' and prefill previousDice
  // via post-load mutation, since seedState doesn't cover that field
  // directly.
  await seedState(page);
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('gammon:gameState') as string);
    raw.dice = null;
    raw.diceRemaining = [];
    raw.previousDice = { d1: 6, d2: 3 };
    raw.turnSnapshots = [];
    localStorage.setItem('gammon:gameState', JSON.stringify(raw));
  });
  await page.reload();
  await page.waitForSelector('[data-testid="board-svg"]');

  // The stale dice are visible with data-stale="true".
  await expect(page.getByTestId('dice-tray')).toHaveAttribute('data-stale', 'true');
  // And the click hit-rect carries action="roll".
  await expect(page.getByTestId('dice-click-hit')).toHaveAttribute('data-action', 'roll');

  // Click the stale dice — should roll, setting state.dice to a real
  // pair (assertable via the dice values rendered on the tray).
  await page.getByTestId('dice-click-hit').click();
  await expect
    .poll(async () => {
      const raw = await page.evaluate(() => localStorage.getItem('gammon:gameState'));
      return raw ? JSON.parse(raw).dice : null;
    })
    .not.toBeNull();
  await expect(page.getByTestId('dice-tray')).toHaveAttribute('data-stale', 'false');
});

test('drag-and-drop with the real mouse API (exercises pointer capture)', async ({
  page,
  browserName,
}) => {
  // The dispatchEvent-based test above sends pointermove/pointerup
  // directly to the destination, which bypasses the pointer-capture
  // mechanism entirely. Real human drags (and `mouse.down/move/up`)
  // route every event after pointerdown back to the source element
  // because we call setPointerCapture on it. This test covers that
  // path so a regression in the elementFromPoint hit-test (which
  // resolves what's *under* the cursor when capture is active) is
  // caught here. WebKit on Playwright doesn't honour mouse-driven
  // pointer events the same way; skip it there and rely on Chromium
  // for this assertion.
  test.skip(browserName === 'webkit', 'WebKit mouse → pointer-event mapping differs');

  await seedState(page, { d1: 6, d2: 5 });

  const source = page.getByTestId('hit-13');
  const dest = page.getByTestId('hit-7');
  const sourceBox = await source.boundingBox();
  const destBox = await dest.boundingBox();
  if (!sourceBox || !destBox) throw new Error('Hit-area locators returned no bounding box');

  const sourceCx = sourceBox.x + sourceBox.width / 2;
  const sourceCy = sourceBox.y + sourceBox.height / 2;
  const destCx = destBox.x + destBox.width / 2;
  const destCy = destBox.y + destBox.height / 2;

  await page.mouse.move(sourceCx, sourceCy);
  await page.mouse.down();
  // Step the mouse so the 6-pixel drag threshold is exceeded and
  // active-drag state engages.
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    await page.mouse.move(sourceCx + (destCx - sourceCx) * t, sourceCy + (destCy - sourceCy) * t);
  }
  await page.mouse.up();

  await expect(page.locator('[data-checker-side="white"][data-position="7"]')).toHaveCount(1);
  await expect(page.locator('[data-checker-side="white"][data-position="13"]')).toHaveCount(4);
});

test('tapping the same source twice cancels the selection', async ({ page }) => {
  const source = page.getByTestId('hit-24');
  await source.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await source.dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  await expect(page.getByTestId('position-24')).toHaveAttribute('data-selected', 'true');
  await source.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await source.dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  await expect(page.getByTestId('position-24')).toHaveAttribute('data-selected', 'false');
});

test('illegal click-to-click move is rejected (board state unchanged, dice still shown)', async ({
  page,
}) => {
  // Seed dice (1, 4); 24 -> 18 needs a 6 — illegal under these dice.
  await seedState(page, { d1: 1, d2: 4 });

  const source = page.getByTestId('hit-24');
  const dest = page.getByTestId('hit-18');

  await source.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await source.dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  await dest.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await dest.dispatchEvent('pointerup', { button: 0, pointerId: 1 });

  // Point 24 still has 2 white checkers; point 18 still empty.
  await expect(page.locator('[data-checker-side="white"][data-position="24"]')).toHaveCount(2);
  await expect(page.locator('[data-checker-side="white"][data-position="18"]')).toHaveCount(0);
  // Dice still display the rolled values.
  await expect(page.getByTestId('die-1')).toHaveAttribute('data-die-value', '1');
  await expect(page.getByTestId('die-2')).toHaveAttribute('data-die-value', '4');
});

test('legal move is accepted and the board state updates', async ({ page }) => {
  await seedState(page, { d1: 1, d2: 4 });

  const source = page.getByTestId('hit-24');
  const dest = page.getByTestId('hit-20');

  await source.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await source.dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  await dest.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await dest.dispatchEvent('pointerup', { button: 0, pointerId: 1 });

  // 24 -> 20 needs die 4; succeeds.
  await expect(page.locator('[data-checker-side="white"][data-position="24"]')).toHaveCount(1);
  await expect(page.locator('[data-checker-side="white"][data-position="20"]')).toHaveCount(1);
});

test('Sprint 4 — moving onto a blot hits the opposing checker (lands on the bar)', async ({
  page,
}) => {
  // Custom layout: white on point 8, black blot on point 5. Dice (3, 4)
  // — die 3 plays 8 -> 5 and hits.
  const points = emptyPoints();
  points[8] = { count: 1, side: 'white' };
  points[5] = { count: 1, side: 'black' };
  await seedState(page, { d1: 3, d2: 4, points });

  const source = page.getByTestId('hit-8');
  const dest = page.getByTestId('hit-5');
  await source.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await source.dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  await dest.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await dest.dispatchEvent('pointerup', { button: 0, pointerId: 1 });

  // After the hit: point 5 holds 1 white checker; black is on the bar.
  await expect(page.locator('[data-checker-side="white"][data-position="5"]')).toHaveCount(1);
  await expect(page.locator('[data-checker-side="black"][data-position="bar"]')).toHaveCount(1);
});

test('Sprint 4 — rolling on a closed-board dance immediately ends the turn', async ({ page }) => {
  // White on bar, black home board fully closed. Any roll dances.
  // Sprint 6: set humanSide=white but flip the dance side so the AI
  // (black) doesn't immediately re-roll and erase the danced notice
  // before the test can observe it. We instead seed the dance the
  // other way: BLACK on bar against a closed white home; then the
  // AI (which is black) auto-rolls, dances, and hands control to
  // the human (white). The notice "Black danced" is visible until
  // the next white-side action.
  const points = emptyPoints();
  for (const p of [1, 2, 3, 4, 5, 6]) {
    points[p] = { count: 2, side: 'white' };
  }
  await seedState(page, {
    points,
    bar: { white: 0, black: 1 },
    side: 'black',
    // No dice — the AI driver dispatches RollDice; black dances; flip.
  });

  // After the AI dances, side becomes white and the notice surfaces.
  // ADR-0014: TurnIndicator's user-facing text is "Your turn"; the raw
  // side identifier lives on the `data-side` attribute.
  await expect(page.getByTestId('side-to-move')).toHaveAttribute('data-side', 'white');
  await expect(page.getByTestId('danced-notice')).toBeVisible();
  await expect(page.getByTestId('danced-notice')).toHaveAttribute('data-danced-side', 'black');
  // 2026-05-11 polish: the dice that caused the dance persist visually
  // (state.previousDice) until the next side rolls, so the user can
  // see what the opponent actually rolled. The tray carries
  // data-stale="true" to mark this state, and the side colour is the
  // side that rolled them (black here).
  await expect(page.getByTestId('dice-tray')).toHaveAttribute('data-stale', 'true');
  await expect(page.getByTestId('dice-tray')).toHaveAttribute('data-side', 'black');
});

test('Sprint 5 — bearing off the 15th checker shows the GameOverPanel; New Game resets', async ({
  page,
}) => {
  // White has 14 borne off and one checker on point 1. Dice (1, 6).
  // Bearing off the last checker triggers a normal win (black has 1 off
  // already in this seed).
  const points = emptyPoints();
  points[1] = { count: 1, side: 'white' };
  // Black layout: 1 off + 14 on point 24 -> normal win once white finishes.
  for (let i = 24; i <= 24; i++) {
    points[i] = { count: 14, side: 'black' };
  }
  await seedState(page, {
    d1: 1,
    d2: 6,
    points,
    off: { white: 14, black: 1 },
  });

  // Game-over panel not yet visible.
  await expect(page.getByTestId('game-over-panel')).toHaveCount(0);

  // Click point 1 then click off to bear off.
  const source = page.getByTestId('hit-1');
  const offTray = page.getByTestId('position-off');
  await source.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await source.dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  await offTray.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await offTray.dispatchEvent('pointerup', { button: 0, pointerId: 1 });

  // Panel appears with the result.
  const panel = page.getByTestId('game-over-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute('data-result-type', 'normal');
  await expect(panel).toHaveAttribute('data-winner', 'white');
  await expect(panel).toHaveAttribute('data-points', '1');

  // Click New Game; panel hides; board returns to starting position.
  await page.getByTestId('new-game-button-panel').click();
  await expect(page.getByTestId('game-over-panel')).toHaveCount(0);
  // 24 has 2 white at start.
  await expect(page.locator('[data-checker-side="white"][data-position="24"]')).toHaveCount(2);
});

test('a checker on the bar must enter — non-bar moves are blocked', async ({ page }) => {
  // White has one checker on the bar; standard starting points.
  // Dice (1, 4): die=1 enters white on point 24; die=4 enters on 21.
  // Both 24 and 21 are not blocked (24 is white-owned; 21 is empty).
  await seedState(page, {
    d1: 1,
    d2: 4,
    bar: { white: 1, black: 0 },
  });

  // Trying to move from a non-bar position (point 13) must be a no-op.
  const wrongSource = page.getByTestId('hit-13');
  const wrongDest = page.getByTestId('hit-12');
  await wrongSource.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await wrongSource.dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  await wrongDest.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await wrongDest.dispatchEvent('pointerup', { button: 0, pointerId: 1 });

  // Point 13 still has 5 white checkers.
  await expect(page.locator('[data-checker-side="white"][data-position="13"]')).toHaveCount(5);

  // The legal bar entry succeeds: bar -> 24 (die 1) is legal.
  const bar = page.getByTestId('position-bar');
  const home24 = page.getByTestId('hit-24');
  await bar.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await bar.dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  await home24.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await home24.dispatchEvent('pointerup', { button: 0, pointerId: 1 });

  // Point 24 now has 3 white checkers (2 starting + 1 from bar).
  await expect(page.locator('[data-checker-side="white"][data-position="24"]')).toHaveCount(3);
});
