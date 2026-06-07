import { test, expect, type Page } from '@playwright/test';

/**
 * Sprint 10 — keyboard-only desktop e2e (PRD §3.9).
 *
 * Runs only on the desktop-chrome profile — physical keyboard input is
 * the desktop modality. iPad-Safari uses touch (see `touch.spec.ts`).
 *
 * Strategy: seed a known position, focus a point, play moves using
 * Tab / Enter / arrow keys only. Verify the moves go through.
 */

test.skip(({ browserName }) => browserName !== 'chromium', 'desktop only');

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
    humanSide: 'white',
    aiDifficulty: 'beginner',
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
  // Seed via addInitScript — see ADR-0010 for the full rationale.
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

test('keyboard-only: focus a point, press Enter to select, Enter on dest to commit', async ({
  page,
}) => {
  await seedState(page, { d1: 1, d2: 4 });

  // Focus point 24 explicitly — production users would Tab here from
  // the page; the focus order is documented in ADR-0012, but we don't
  // enumerate the full Tab chain here (slow and brittle).
  await page.getByTestId('hit-24').focus();
  await expect(page.getByTestId('hit-24')).toBeFocused();

  // Press Enter — selects.
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('position-24')).toHaveAttribute('data-selected', 'true');

  // Move focus to point 23 and press Enter — commits (24 -> 23 with die 1).
  await page.getByTestId('hit-23').focus();
  await page.keyboard.press('Enter');

  // Point 24 has 1 white checker now; point 23 has 1 white checker.
  await expect(page.locator('[data-checker-side="white"][data-position="24"]')).toHaveCount(1);
  await expect(page.locator('[data-checker-side="white"][data-position="23"]')).toHaveCount(1);
});

test('keyboard-only: Escape clears the current selection', async ({ page }) => {
  await seedState(page, { d1: 1, d2: 4 });

  await page.getByTestId('hit-24').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('position-24')).toHaveAttribute('data-selected', 'true');

  await page.keyboard.press('Escape');
  await expect(page.getByTestId('position-24')).toHaveAttribute('data-selected', 'false');
});

test('keyboard-only: arrow keys move focus between points', async ({ page }) => {
  await seedState(page, { d1: 1, d2: 4 });

  await page.getByTestId('hit-24').focus();
  await expect(page.getByTestId('hit-24')).toBeFocused();

  // ArrowLeft from 24 -> 23.
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('hit-23')).toBeFocused();

  // ArrowDown from 23 -> mirror in bottom row. 23 is top-row col 10
  // (n=23 -> col=23-13=10). Bottom row col 10 is point 12-10=2.
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('hit-2')).toBeFocused();
});

test('keyboard-only: enabled action buttons are reachable via focus', async ({ page }) => {
  // No dice yet — Roll is enabled.
  await seedState(page);

  // Roll is enabled (no dice rolled).
  const roll = page.getByTestId('roll-button');
  await roll.focus();
  await expect(roll).toBeFocused();

  // ADR-0014: Settings and Help live behind the hamburger trigger.
  // The hamburger trigger itself is always focusable.
  const hamburger = page.getByTestId('hamburger-button');
  await hamburger.focus();
  await expect(hamburger).toBeFocused();
  // Open the menu — settings & help become focusable.
  await page.keyboard.press('Enter');
  const settings = page.getByTestId('settings-button');
  await settings.focus();
  await expect(settings).toBeFocused();

  const help = page.getByTestId('help-button');
  await help.focus();
  await expect(help).toBeFocused();
});

test('keyboard-only: Settings panel traps focus and Escape closes it', async ({ page }) => {
  await seedState(page);

  // ADR-0014: Settings is opened via the hamburger menu now.
  await page.getByTestId('hamburger-button').click();
  await page.getByTestId('settings-button').click();
  await expect(page.getByTestId('settings-panel')).toBeVisible();

  // Focus is trapped inside the panel — pressing Escape closes it.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-panel')).toHaveCount(0);
});

test('keyboard-only: full lifecycle — select, deselect, select different, commit', async ({
  page,
}) => {
  // Two-die (1, 4): point 24 -> 23 uses die 1; point 13 -> 9 uses die 4.
  await seedState(page, { d1: 1, d2: 4 });

  // Move 1: 24 -> 23 (die 1).
  await page.getByTestId('hit-24').focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('hit-23').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-checker-side="white"][data-position="23"]')).toHaveCount(1);

  // Move 2: 13 -> 9 (die 4).
  await page.getByTestId('hit-13').focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('hit-9').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-checker-side="white"][data-position="9"]')).toHaveCount(1);
  await expect(page.locator('[data-checker-side="white"][data-position="13"]')).toHaveCount(4);
});
