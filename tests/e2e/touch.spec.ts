import { test, expect, type Page } from '@playwright/test';

/**
 * Sprint 10 — touch input e2e on iPad-Safari (PRD §3.9).
 *
 * Runs only on the ipad-safari profile — desktop-chrome covers
 * keyboard input separately (`keyboard.spec.ts`).
 *
 * Strategy: synthesise touch via the same pointer-event dispatch
 * pattern used in `board.spec.ts` (per ADR-0010) — the production
 * code uses pointer events exclusively and behaves identically for
 * mouse and touch input. A native-touch step using
 * `page.touchscreen.tap()` covers the Roll button; the board moves
 * use pointer-event dispatch with `pointerType: 'touch'` for fidelity
 * with how iPad-Safari delivers them.
 */

test.skip(({ browserName }) => browserName !== 'webkit', 'iPad-Safari only');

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

test('iPad touch: tap-and-tap moves a checker', async ({ page }) => {
  await seedState(page, { d1: 1, d2: 4 });
  const source = page.getByTestId('hit-24');
  const dest = page.getByTestId('hit-23');

  // Tap source.
  await source.dispatchEvent('pointerdown', {
    button: 0,
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
  });
  await source.dispatchEvent('pointerup', {
    button: 0,
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
  });
  await expect(page.getByTestId('position-24')).toHaveAttribute('data-selected', 'true');

  // Tap destination.
  await dest.dispatchEvent('pointerdown', {
    button: 0,
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
  });
  await dest.dispatchEvent('pointerup', {
    button: 0,
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
  });

  await expect(page.locator('[data-checker-side="white"][data-position="23"]')).toHaveCount(1);
});

test('iPad touch: drag a checker via pointer-event dispatch', async ({ page }) => {
  await seedState(page, { d1: 6, d2: 5 });
  const source = page.getByTestId('hit-13');
  const dest = page.getByTestId('hit-7');
  const sourceBox = await source.boundingBox();
  const destBox = await dest.boundingBox();
  if (!sourceBox || !destBox) throw new Error('hit boxes missing');
  const sx = sourceBox.x + sourceBox.width / 2;
  const sy = sourceBox.y + sourceBox.height / 2;
  const dx = destBox.x + destBox.width / 2;
  const dy = destBox.y + destBox.height / 2;

  await source.dispatchEvent('pointerdown', {
    button: 0,
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
    clientX: sx,
    clientY: sy,
  });
  await source.dispatchEvent('pointermove', {
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
    clientX: sx + 30,
    clientY: sy + 10,
  });
  await dest.dispatchEvent('pointermove', {
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
    clientX: dx,
    clientY: dy,
  });
  await dest.dispatchEvent('pointerup', {
    button: 0,
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
    clientX: dx,
    clientY: dy,
  });

  await expect(page.locator('[data-checker-side="white"][data-position="7"]')).toHaveCount(1);
});

test('iPad touch: action buttons respond to native touchscreen tap', async ({ page }) => {
  // ADR-0014: the hamburger trigger replaces the Settings button as
  // the primary "tap a button" target. Tapping it opens the menu;
  // tapping Settings inside opens the Settings modal. Both legs of
  // the touch path are exercised here.
  await seedState(page);
  const hamburger = page.getByTestId('hamburger-button');
  const box = await hamburger.boundingBox();
  if (!box) throw new Error('hamburger-button has no bounding box');
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByTestId('hamburger-menu')).toBeVisible();
  const settingsBtn = page.getByTestId('settings-button');
  const sBox = await settingsBtn.boundingBox();
  if (!sBox) throw new Error('settings-button has no bounding box');
  await page.touchscreen.tap(sBox.x + sBox.width / 2, sBox.y + sBox.height / 2);
  await expect(page.getByTestId('settings-panel')).toBeVisible();
});

test('iPad touch: hamburger button meets the 44 px touch-target minimum (ADR-0014)', async ({
  page,
}) => {
  await seedState(page);
  const box = await page.getByTestId('hamburger-button').boundingBox();
  expect(box, 'hamburger-button should have a bounding box').not.toBeNull();
  expect(box!.width, 'hamburger-button width').toBeGreaterThanOrEqual(44);
  expect(box!.height, 'hamburger-button height').toBeGreaterThanOrEqual(44);
});

test('iPad touch: every interactive hit area meets the 44 px minimum', async ({ page }) => {
  await seedState(page);

  // Sample a few representative hit areas: corner points, bar, off-tray.
  const ids = ['hit-1', 'hit-12', 'hit-13', 'hit-24', 'hit-bar', 'hit-off'];
  for (const id of ids) {
    const box = await page.getByTestId(id).boundingBox();
    expect(box, `${id} should have a bounding box`).not.toBeNull();
    expect(box!.width, `${id} width`).toBeGreaterThanOrEqual(44);
    expect(box!.height, `${id} height`).toBeGreaterThanOrEqual(44);
  }
});

test('iPad touch: tap a checker on the bar then a destination to enter', async ({ page }) => {
  // White on bar; dice (1, 4); enter on point 24 (die 1) is legal.
  await seedState(page, {
    d1: 1,
    d2: 4,
    bar: { white: 1, black: 0 },
  });

  const bar = page.getByTestId('hit-bar');
  const home24 = page.getByTestId('hit-24');

  await bar.dispatchEvent('pointerdown', {
    button: 0,
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
  });
  await bar.dispatchEvent('pointerup', {
    button: 0,
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
  });
  await home24.dispatchEvent('pointerdown', {
    button: 0,
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
  });
  await home24.dispatchEvent('pointerup', {
    button: 0,
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
  });

  // Point 24 now has 3 whites (2 starting + 1 entered).
  await expect(page.locator('[data-checker-side="white"][data-position="24"]')).toHaveCount(3);
});
