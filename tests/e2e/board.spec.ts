import { test, expect } from '@playwright/test';

/**
 * Sprint 2 e2e: load -> roll -> click-and-click move -> reload (state
 * persists) -> drag-and-drop move (lands on the right point).
 *
 * Runs on both the desktop-chrome and ipad-safari (webkit) Playwright
 * profiles. Drag-and-drop on webkit needs `mouse.move` / `mouse.down` /
 * `mouse.up` rather than `dragTo()` because we use pointer events
 * exclusively (per CLAUDE.md invariant 4).
 */

const STORAGE_KEY = 'gammon:gameState';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  // Clear any persisted state from a previous run on the same browser
  // profile so each test starts fresh.
  await page.evaluate((key) => window.localStorage.removeItem(key), STORAGE_KEY);
  await page.reload();
});

test('initial board renders with 15+15 starting checkers', async ({ page }) => {
  await expect(page).toHaveTitle('Gammon');
  // Use locators of testids; counted attribute selector matches all
  // checker circles regardless of position.
  await expect(page.getByTestId('board-svg')).toBeVisible();
  await expect(page.getByTestId('checker-white')).toHaveCount(15);
  await expect(page.getByTestId('checker-black')).toHaveCount(15);
});

test('roll updates the dice display', async ({ page }) => {
  const die1 = page.getByTestId('die-1');
  await expect(die1).toHaveAttribute('data-die-value', '');
  await page.getByTestId('roll-button').click();
  await expect(die1).toHaveAttribute('data-die-value', /^[1-6]$/);
  await expect(page.getByTestId('die-2')).toHaveAttribute('data-die-value', /^[1-6]$/);
});

test('click-and-click moves a checker and persists across reload', async ({ page }) => {
  await page.getByTestId('roll-button').click();

  // Click point 24 (white source), then point 23 (destination).
  // We dispatch through the wrapping hit-area rect so touch is well-served.
  const source = page.getByTestId('hit-24');
  const dest = page.getByTestId('hit-23');

  // Tap source (selects), tap destination (commits).
  // Use dispatch of pointer events to bypass dragTo gestures and match
  // the input model the Board uses.
  await source.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await source.dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  await dest.dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await dest.dispatchEvent('pointerup', { button: 0, pointerId: 1 });

  // Inspect the SVG: point 23 should now have one white checker.
  const whitesAt23 = page.getByTestId('position-23').locator('[data-testid="checker-white"]');
  await expect(whitesAt23).toHaveCount(1);

  // Now reload and verify state persisted.
  await page.reload();
  const whitesAt23AfterReload = page
    .getByTestId('position-23')
    .locator('[data-testid="checker-white"]');
  await expect(whitesAt23AfterReload).toHaveCount(1);
});

test('drag-and-drop moves a checker to the dropped position', async ({ page }) => {
  // Drag from point 13 (5 white checkers) to point 7 (empty initially).
  //
  // Direct dispatchEvent of pointer events on the elements bypasses the
  // Playwright mouse driver, ensuring identical input flow on chromium
  // and webkit (the iPad-Safari profile).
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
  // Move past the drag threshold (DRAG_THRESHOLD = 6 px in Board.tsx).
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

  // Point 7 should now have one white checker (was empty).
  const whitesAt7 = page.getByTestId('position-7').locator('[data-testid="checker-white"]');
  await expect(whitesAt7).toHaveCount(1);

  // And point 13 should have lost one (4 visible).
  const whitesAt13 = page.getByTestId('position-13').locator('[data-testid="checker-white"]');
  await expect(whitesAt13).toHaveCount(4);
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
