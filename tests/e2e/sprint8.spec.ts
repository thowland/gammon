import { test, expect, type Page } from '@playwright/test';

/**
 * Sprint 8 e2e: around-the-board UI elements.
 *
 *   1. Settings panel: open, toggle pip count off, verify it disappears,
 *      reload, verify it stayed off.
 *   2. Show Moves: click, verify overlay, click again, verify gone.
 *   3. Resign mid-game, confirm, verify scoreboard updates and game-over
 *      panel surfaces.
 *   4. Make a move, verify the move log entry appears with expected
 *      notation.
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
  pts[24] = { count: 2, side: 'white' };
  pts[13] = { count: 5, side: 'white' };
  pts[8] = { count: 3, side: 'white' };
  pts[6] = { count: 5, side: 'white' };
  pts[1] = { count: 2, side: 'black' };
  pts[12] = { count: 5, side: 'black' };
  pts[17] = { count: 3, side: 'black' };
  pts[19] = { count: 5, side: 'black' };
  return pts;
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
    humanSide: opts.humanSide ?? 'white',
    aiDifficulty: opts.aiDifficulty ?? 'beginner',
    match: {
      target: 7,
      score: { white: 0, black: 0 },
      cubeValue: 1,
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

/**
 * Helper: open the hamburger menu so secondary actions are reachable.
 * ADR-0014 moved Settings, Help, Resign, Show Moves, Undo, Reset Turn,
 * New Match, and Stats into the hamburger menu.
 */
async function openMenu(page: Page): Promise<void> {
  await page.getByTestId('hamburger-button').click();
  await expect(page.getByTestId('hamburger-menu')).toBeVisible();
}

test('Settings: toggle pip count off, reload, stays off', async ({ page }) => {
  await seedState(page);
  await expect(page.getByTestId('pip-count')).toBeVisible();
  await openMenu(page);
  await page.getByTestId('settings-button').click();
  await expect(page.getByTestId('settings-panel')).toBeVisible();
  await page.getByTestId('settings-pip-count').click();
  // Pip count disappears immediately.
  await expect(page.getByTestId('pip-count')).toHaveCount(0);
  // Close settings.
  await page.getByTestId('settings-close-button').click();
  // Reload — setting should persist.
  await page.reload();
  await expect(page.getByTestId('board-svg')).toBeVisible();
  await expect(page.getByTestId('pip-count')).toHaveCount(0);
});

test('Show Moves: toggle on, overlay visible; toggle off, gone', async ({ page }) => {
  await seedState(page, { d1: 1, d2: 4 });
  await expect(page.getByTestId('show-moves-overlay')).toHaveCount(0);
  // Show Moves is a toggle inside the menu — toggling it keeps the
  // menu open (UXD §D.1) so the user sees the state change.
  await openMenu(page);
  await page.getByTestId('show-moves-button').click();
  await expect(page.getByTestId('show-moves-overlay')).toBeVisible();
  await page.getByTestId('show-moves-button').click();
  await expect(page.getByTestId('show-moves-overlay')).toHaveCount(0);
});

test('Resign mid-game: confirm, scoreboard updates, game-over panel surfaces', async ({ page }) => {
  await seedState(page);
  // Initial scoreboard 0-0.
  await expect(page.getByTestId('scoreboard-white')).toHaveAttribute('data-score', '0');
  await expect(page.getByTestId('scoreboard-black')).toHaveAttribute('data-score', '0');
  // Click Resign -> dialog appears.
  await openMenu(page);
  await page.getByTestId('resign-button').click();
  await expect(page.getByTestId('resign-dialog')).toBeVisible();
  // Confirm resign.
  await page.getByTestId('resign-confirm-button').click();
  // Game-over panel appears with the AI as the winner.
  await expect(page.getByTestId('game-over-panel')).toBeVisible();
  await expect(page.getByTestId('game-over-panel')).toHaveAttribute('data-winner', 'black');
  // Match score updated: human (white) 0, AI (black) 1.
  await expect(page.getByTestId('scoreboard-black')).toHaveAttribute('data-score', '1');
});

test('Resign cancel keeps game in progress', async ({ page }) => {
  await seedState(page);
  await openMenu(page);
  await page.getByTestId('resign-button').click();
  await page.getByTestId('resign-cancel-button').click();
  await expect(page.getByTestId('resign-dialog')).toHaveCount(0);
  await expect(page.getByTestId('game-over-panel')).toHaveCount(0);
});

test('Move log entry appears after a committed turn with expected notation', async ({ page }) => {
  // Seed dice (1, 4) so the human can play 24->23 (die 1), 24->20 (die 4).
  await seedState(page, { d1: 1, d2: 4 });
  // Play first move: 24 -> 23.
  const hit24 = page.getByTestId('hit-24');
  const hit23 = page.getByTestId('hit-23');
  await hit24.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await hit24.dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  await hit23.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await hit23.dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  // Play second move: 24 -> 20.
  const hit20 = page.getByTestId('hit-20');
  await hit24.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await hit24.dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  await hit20.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await hit20.dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  // Click Done to commit the turn.
  await page.getByTestId('done-button').click();
  // ADR-0016: the move log lives in a modal opened from the hamburger.
  await openMenu(page);
  await page.getByTestId('move-log-button').click();
  await expect(page.getByTestId('move-log-dialog')).toBeVisible();
  // Move log first entry should be "24/23 24/20".
  await expect(page.getByTestId('move-log-entry-0')).toContainText('24/23 24/20');
});

test('Help button opens the rules-help modal', async ({ page }) => {
  await seedState(page);
  await expect(page.getByTestId('rules-help')).toHaveCount(0);
  await openMenu(page);
  await page.getByTestId('help-button').click();
  await expect(page.getByTestId('rules-help')).toBeVisible();
  await page.getByTestId('rules-help-close-button').click();
  await expect(page.getByTestId('rules-help')).toHaveCount(0);
});

test('Pip count shows 167-167 for the starting position', async ({ page }) => {
  await seedState(page);
  await expect(page.getByTestId('pip-count-white')).toHaveAttribute('data-value', '167');
  await expect(page.getByTestId('pip-count-black')).toHaveAttribute('data-value', '167');
});
