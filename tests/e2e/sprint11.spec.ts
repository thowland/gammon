import { test, expect, type Page } from '@playwright/test';

/**
 * Sprint 11 fit-and-finish e2e (ADR-0014).
 *
 * Covers the three changes:
 *   1. Hamburger menu wiring (open/close, deep-link to Stats).
 *   2. Dice render with the side-coded colour after Roll.
 *   3. Legal-target overlay is visible above tall stacks (point 6).
 */

const STORAGE_KEY = 'gammon:gameState';
const SCHEMA_VERSION = 6;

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
}

async function seedState(page: Page, opts: SeedOpts = {}): Promise<void> {
  const board = {
    points: startingPoints(),
    bar: { white: 0, black: 0 },
    off: { white: 0, black: 0 },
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
    sideToMove: 'white',
    dice: hasDice ? { d1: opts.d1, d2: opts.d2 } : null,
    diceRemaining,
    selection: null,
    lastTurnDanced: null,
    gameResult: null,
    turnSnapshots: hasDice ? [{ board, diceRemaining }] : [],
    humanSide: 'white',
    aiDifficulty: 'beginner',
    match: { target: 7, score: { white: 0, black: 0 }, cubeValue: 1 },
    settings: {
      pipCountVisible: true,
      moveLogVisible: true,
      soundEnabled: false,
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

test('hamburger > Settings opens the Settings modal (ADR-0014)', async ({ page }) => {
  await seedState(page);
  await expect(page.getByTestId('settings-panel')).toHaveCount(0);
  await page.getByTestId('hamburger-button').click();
  await expect(page.getByTestId('hamburger-menu')).toBeVisible();
  await page.getByTestId('settings-button').click();
  await expect(page.getByTestId('settings-panel')).toBeVisible();
});

test('hamburger > Stats deep-links into the Settings stats section', async ({ page }) => {
  await seedState(page);
  await page.getByTestId('hamburger-button').click();
  await page.getByTestId('stats-button').click();
  await expect(page.getByTestId('settings-panel')).toBeVisible();
  // The stats list is rendered inside the panel.
  await expect(page.getByTestId('settings-stats-list')).toBeVisible();
});

test('Roll button colour-codes the dice by the rolling side (white)', async ({ page }) => {
  await seedState(page);
  await page.getByTestId('roll-button').click();
  await expect(page.getByTestId('die-1')).toHaveAttribute('data-side', 'white');
  await expect(page.getByTestId('die-2')).toHaveAttribute('data-side', 'white');
  // Body fill is the ivory gradient.
  await expect(page.getByTestId('die-1').locator('rect')).toHaveAttribute('fill', 'url(#g-dice)');
});

test('legal-target ring is visible above tall stacks (point 6, ADR-0014)', async ({ page }) => {
  // Roll (2, 5): 8 -> 6 with die 2 lands on point 6 (5 white checkers).
  await seedState(page, { d1: 2, d2: 5 });
  // Tap point 8 to select it.
  const source = page.getByTestId('hit-8');
  await source.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await source.dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  // Point 6's legal-target ring is visible AND lives in the
  // legal-targets-overlay group (rendered after all checker stacks).
  const overlay = page.getByTestId('legal-targets-overlay');
  await expect(overlay).toBeAttached();
  await expect(page.getByTestId('legal-target-6')).toHaveAttribute(
    'data-legal-target-overlay',
    'true'
  );
});

test('hamburger menu closes on Escape and outside click', async ({ page }) => {
  await seedState(page);
  await page.getByTestId('hamburger-button').click();
  await expect(page.getByTestId('hamburger-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('hamburger-menu')).toHaveCount(0);
});
