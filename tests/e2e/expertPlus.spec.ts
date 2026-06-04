/**
 * Sprint 12 — Expert+ smoke e2e.
 *
 * Two narrow checks:
 *   - The Expert+ option is present in the settings dropdown with the
 *     correct label.
 *   - Selecting it from a fresh state persists across reload (the wiring
 *     path through dispatch → reducer → persistence → reload survives).
 *
 * Strategy correctness lives in the integration tests; the e2e here just
 * proves the option is reachable and round-trips. A previous draft tried
 * to dispatch a full move sequence to observe the AI take its turn; that
 * coupled the smoke too tightly to pointer-event plumbing and was flaky.
 */

import { test, expect } from '@playwright/test';

const STORAGE_KEY = 'gammon:gameState';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate((key) => window.localStorage.removeItem(key), STORAGE_KEY);
  await page.reload();
  await expect(page.getByTestId('board-svg')).toBeVisible();
});

test('Expert+ option is selectable from the settings panel', async ({ page }) => {
  await page.getByTestId('hamburger-button').click();
  await page.getByTestId('settings-button').click();
  const sel = page.getByTestId('settings-ai-difficulty');
  await expect(sel).toBeVisible();
  await expect(sel.locator('option[value="expert-plus"]')).toHaveText('Expert+');
  await sel.selectOption('expert-plus');
  await expect(sel).toHaveValue('expert-plus');
});

test('selecting Expert+ persists across a reload', async ({ page }) => {
  await page.getByTestId('hamburger-button').click();
  await page.getByTestId('settings-button').click();
  await page.getByTestId('settings-ai-difficulty').selectOption('expert-plus');
  // Trigger a state save by closing the panel (the provider's saveEffect
  // fires on state change), then reload.
  await page.reload();
  await expect(page.getByTestId('board-svg')).toBeVisible();
  await page.getByTestId('hamburger-button').click();
  await page.getByTestId('settings-button').click();
  await expect(page.getByTestId('settings-ai-difficulty')).toHaveValue('expert-plus');
});
