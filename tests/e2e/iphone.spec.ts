import { test, expect } from '@playwright/test';

/**
 * iPhone-landscape layout — ADR-0018.
 *
 * Runs only under the `iphone-landscape` Playwright project (see
 * `playwright.config.ts`), which uses the `iPhone 14 landscape`
 * device profile (~844 × 390 px). The compact layout activates via
 * the `(max-height: 500 px)` media query.
 *
 * Asserts the changes that ride that breakpoint:
 *   - Header is the compact ~40 px size, Roll/Done shrunk to 80 × 36.
 *   - Scoreboard and PipCount are hidden in the header and visible
 *     inside the hamburger menu's info wrapper.
 *   - Turn indicator switches to the short-form label ("You").
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.removeItem('gammon:gameState'));
  await page.reload();
  await page.waitForSelector('[data-testid="board-svg"]');
});

test('compact header dimensions on iPhone landscape', async ({ page }) => {
  const header = await page.getByTestId('gammon-header').boundingBox();
  expect(header?.height).toBeLessThanOrEqual(48);

  const roll = await page.getByTestId('roll-button').boundingBox();
  expect(roll?.width).toBeLessThanOrEqual(96);
  expect(roll?.height).toBeLessThanOrEqual(48);
});

test('scoreboard and pip count are hidden in the header', async ({ page }) => {
  const scoreboardBox = await page.getByTestId('scoreboard').first().boundingBox();
  // The scoreboard inside the header has display:none on phone, so
  // boundingBox returns null.
  expect(scoreboardBox).toBeNull();

  const pipBox = await page.getByTestId('pip-count').first().boundingBox();
  expect(pipBox).toBeNull();
});

test('hamburger menu surfaces scoreboard + pip count in its info group', async ({ page }) => {
  await page.getByTestId('hamburger-button').click();
  await expect(page.getByTestId('hamburger-menu-info')).toBeVisible();
  // The Scoreboard / PipCount components live inside the info wrapper
  // and are visible there on phone.
  const sb = page.getByTestId('hamburger-menu-info').getByTestId('scoreboard');
  await expect(sb).toBeVisible();
  await expect(sb.getByTestId('scoreboard-target')).toContainText('Match to 7');
  const pip = page.getByTestId('hamburger-menu-info').getByTestId('pip-count');
  await expect(pip).toBeVisible();
  await expect(pip.getByTestId('pip-count-white')).toContainText('White: 167');
});

test('turn indicator uses the short-form label ("You")', async ({ page }) => {
  // The long label has display:none under the height media query;
  // the short label takes its place. The data-testid stays on the
  // long label so existing assertions keep working — but a screen
  // reader / sighted user sees the short variant.
  const short = page.getByTestId('side-to-move-short');
  await expect(short).toHaveText('You');
});

test('rotate hint is hidden in landscape and shown in portrait', async ({ page }) => {
  // Landscape (the default for this project): hint hidden.
  await expect(page.getByTestId('rotate-hint')).toBeHidden();

  // Force a portrait viewport (narrow + tall) and reload — the hint
  // should appear under the (orientation: portrait) and (max-width:
  // 500px) query.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId('rotate-hint')).toBeVisible();

  // Back to landscape — hint hides again.
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByTestId('rotate-hint')).toBeHidden();
});
