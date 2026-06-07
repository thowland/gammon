import { test, expect, type Page } from '@playwright/test';

/**
 * Sprint 7 e2e: match-to-N flow.
 *
 * Covered cases:
 *   1. A 1-point match: bear off the 15th white checker -> match-over
 *      panel + scoreboard reads 1-0. Click New Match -> match resets
 *      to 0-0.
 *   2. The scoreboard reflects the running match score after the
 *      first game's result is applied.
 *
 * Both cases run on the desktop-chrome and ipad-safari profiles.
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

interface SeedOpts {
  d1?: 1 | 2 | 3 | 4 | 5 | 6;
  d2?: 1 | 2 | 3 | 4 | 5 | 6;
  side?: 'white' | 'black';
  humanSide?: 'white' | 'black';
  aiDifficulty?: 'beginner' | 'intermediate' | 'expert' | 'expert-plus';
  points?: PointShape[];
  bar?: { white: number; black: number };
  off?: { white: number; black: number };
  matchTarget?: number;
  matchScore?: { white: number; black: number };
}

async function seedState(page: Page, opts: SeedOpts = {}): Promise<void> {
  const board = {
    points: opts.points ?? emptyPoints(),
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
    humanSide: opts.humanSide ?? 'white',
    aiDifficulty: opts.aiDifficulty ?? 'beginner',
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
  // Sprint 8 stability fix: see board.spec.ts seedState. Use
  // `addInitScript` to write the seed BEFORE the app's scripts run, so
  // the GameProvider's `init()` reads the seed without racing against
  // the provider's mount-side `saveEffect`. ADR-0010.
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
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate((key) => window.localStorage.removeItem(key), STORAGE_KEY);
  await page.reload();
});

test('a 1-point match ends after a single bear-off and shows the match-over panel', async ({
  page,
}) => {
  // Seed: white has 14 borne off and one checker on point 1; black
  // has 1 borne off and 14 on point 24 (so the result is a normal win
  // - 1 point). Match target = 1.
  const points = emptyPoints();
  points[1] = { count: 1, side: 'white' };
  points[24] = { count: 14, side: 'black' };
  await seedState(page, {
    d1: 1,
    d2: 6,
    points,
    off: { white: 14, black: 1 },
    matchTarget: 1,
    matchScore: { white: 0, black: 0 },
  });

  // Scoreboard initially shows 0-0 / Match to 1.
  await expect(page.getByTestId('scoreboard')).toHaveAttribute('data-target', '1');
  await expect(page.getByTestId('scoreboard-white')).toHaveAttribute('data-score', '0');
  await expect(page.getByTestId('scoreboard-black')).toHaveAttribute('data-score', '0');

  // Bear off the last checker (1 -> off, die 1).
  const source = page.getByTestId('hit-1');
  const offTray = page.getByTestId('position-off');
  await source.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await source.dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  await offTray.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await offTray.dispatchEvent('pointerup', { button: 0, pointerId: 1 });

  // Match-over panel surfaces with the match-over flavour.
  const panel = page.getByTestId('game-over-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute('data-match-over', 'true');
  await expect(panel).toHaveAttribute('data-match-winner', 'white');

  // Scoreboard now reflects 1-0.
  await expect(page.getByTestId('scoreboard-white')).toHaveAttribute('data-score', '1');
  await expect(page.getByTestId('scoreboard-black')).toHaveAttribute('data-score', '0');

  // CTA is "New Match"; clicking it resets the match score and the
  // board, and the panel hides.
  await page.getByTestId('new-match-button-panel').click();
  await expect(page.getByTestId('game-over-panel')).toHaveCount(0);
  await expect(page.getByTestId('scoreboard-white')).toHaveAttribute('data-score', '0');
  await expect(page.getByTestId('scoreboard-black')).toHaveAttribute('data-score', '0');
  // Board returns to starting position.
  await expect(page.locator('[data-checker-side="white"][data-position="24"]')).toHaveCount(2);
});

test('scoreboard updates after the first game in a multi-game match (Continue)', async ({
  page,
}) => {
  // target=7 so a single normal win does NOT end the match. Continue
  // button preserves the score. We test that:
  //   - after bearing off, scoreboard reads 1-0
  //   - the panel shows the "match continues" flavour with Continue
  //   - clicking Continue starts a new game, scoreboard still 1-0.
  const points = emptyPoints();
  points[1] = { count: 1, side: 'white' };
  points[24] = { count: 14, side: 'black' };
  await seedState(page, {
    d1: 1,
    d2: 6,
    points,
    off: { white: 14, black: 1 },
    matchTarget: 7,
    matchScore: { white: 0, black: 0 },
  });

  // Bear off.
  const source = page.getByTestId('hit-1');
  const offTray = page.getByTestId('position-off');
  await source.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await source.dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  await offTray.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await offTray.dispatchEvent('pointerup', { button: 0, pointerId: 1 });

  // Panel: game-over flavour, match continues.
  const panel = page.getByTestId('game-over-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute('data-match-over', 'false');
  // Match line in panel mentions the running score.
  const matchLine = page.getByTestId('game-over-match-line');
  await expect(matchLine).toContainText('White 1');
  await expect(matchLine).toContainText('target 7');

  // Scoreboard: 1-0.
  await expect(page.getByTestId('scoreboard-white')).toHaveAttribute('data-score', '1');

  // Continue -> board resets, scoreboard preserved.
  await page.getByTestId('new-game-button-panel').click();
  await expect(page.getByTestId('game-over-panel')).toHaveCount(0);
  await expect(page.getByTestId('scoreboard-white')).toHaveAttribute('data-score', '1');
  await expect(page.getByTestId('scoreboard-black')).toHaveAttribute('data-score', '0');
  // Board at starting position again.
  await expect(page.locator('[data-checker-side="white"][data-position="24"]')).toHaveCount(2);
});

test('match-length selector is disabled once the match has started', async ({ page }) => {
  // Simulate a match where one game has already finished.
  // ADR-0014: the match-length selector lives only in the Settings
  // modal now (the `Controls.tsx` quick-access copy was removed).
  await seedState(page, {
    matchTarget: 7,
    matchScore: { white: 1, black: 0 },
  });
  await page.getByTestId('hamburger-button').click();
  await page.getByTestId('settings-button').click();
  await expect(page.getByTestId('settings-panel')).toBeVisible();
  const select = page.getByTestId('settings-match-length');
  await expect(select).toBeDisabled();
});

test('match-length selector is enabled before any game has finished', async ({ page }) => {
  await seedState(page);
  await page.getByTestId('hamburger-button').click();
  await page.getByTestId('settings-button').click();
  await expect(page.getByTestId('settings-match-length')).toBeEnabled();
});
