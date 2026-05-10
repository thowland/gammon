import { test, expect } from '@playwright/test';

/**
 * Sprint 9 — visual smoke test.
 *
 * Snapshot diffing across desktop-chrome and ipad-safari (webkit) is
 * historically brittle: subpixel font rendering, anti-aliasing, and
 * gradient interpolation differ enough between engines to break a
 * pixel-level diff. We instead assert structural / computed-style
 * facts that catch the regressions we actually care about:
 *
 *   1. The theme block is present (every gradient def is in the DOM).
 *   2. The first triangle renders as a wood gradient (not a flat
 *      colour) — guards against accidental theme regressions.
 *   3. The board frame fill resolves to the wood frame gradient.
 *   4. The bar's fill resolves to the bar gradient.
 *   5. Page background is the leather/felt gradient (not white).
 *
 * If the entire board accidentally went green/white/etc, at least
 * one of these would fail; if the wood gradient ids changed without
 * the consuming components being updated, several would.
 *
 * Runs on both Playwright profiles (desktop-chrome, ipad-safari).
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  // Wait for the initial render to settle.
  await expect(page.getByTestId('board-svg')).toBeVisible();
});

test('initial board renders the traditional theme palette', async ({ page }) => {
  // 1. Every theme gradient id is in the DOM.
  const requiredGradients = [
    'g-frame',
    'g-surface-left',
    'g-surface-right',
    'g-point-light-down',
    'g-point-light-up',
    'g-point-dark-down',
    'g-point-dark-up',
    'g-bar',
    'g-checker-white',
    'g-checker-black',
    'g-off-tray',
    'g-dice',
  ];
  for (const id of requiredGradients) {
    await expect(page.locator(`#${id}`)).toHaveCount(1);
  }
});

test('triangles use the wood gradient (not a flat fill)', async ({ page }) => {
  const triangleFill = await page.getByTestId('triangle-1').getAttribute('fill');
  expect(triangleFill).toMatch(/^url\(#g-point-/);
  // The bar's fill is the bar gradient.
  const barFill = await page.getByTestId('bar-rect').getAttribute('fill');
  expect(barFill).toBe('url(#g-bar)');
  // The board frame is the frame gradient.
  const frameFill = await page.getByTestId('board-frame').getAttribute('fill');
  expect(frameFill).toBe('url(#g-frame)');
});

test('board has a finished theme attribute', async ({ page }) => {
  await expect(page.getByTestId('board-svg')).toHaveAttribute('data-theme', 'traditional');
});

test('page background is the leather/felt gradient', async ({ page }) => {
  // The body's computed background should not be white. We sniff the
  // computed style and assert it is not the default page colour.
  const bodyBg = await page.evaluate(() => window.getComputedStyle(document.body).background);
  // The gradient is the leather gradient — anything non-trivial passes.
  expect(bodyBg).not.toMatch(/^rgba?\(255, 255, 255/);
  expect(bodyBg).toMatch(/gradient|rgb\(13|rgb\(31|rgb\(15/i);
});

test('checkers render as gradient-filled discs (not solid hex)', async ({ page }) => {
  // The Checker component wraps each circle in a `<g class="gammon-checker">`.
  const whiteCheckers = page.locator('[data-testid="checker-white"]');
  // The Point in test renders 5 visible whites on point 13 (and elsewhere).
  await expect(whiteCheckers).toHaveCount(15);
  // The first white checker's outer circle should reference the gradient.
  const firstWhiteOuterFill = await page
    .locator('[data-testid="checker-white"]')
    .first()
    .locator('circle')
    .first()
    .getAttribute('fill');
  expect(firstWhiteOuterFill).toBe('url(#g-checker-white)');
});

test('dice tumble class fires on a fresh roll', async ({ page }) => {
  // ADR-0014: pre-roll, no die element renders at all (no
  // placeholder rect or "–"). The tumble class only appears after the
  // dice materialise on Roll click.
  await expect(page.getByTestId('die-1')).toHaveCount(0);
  await page.getByTestId('roll-button').click();
  await expect(page.getByTestId('die-1')).toHaveClass(/tumbling/, { timeout: 1000 });
});

test('dice colour-code by the side that rolled them (ADR-0014)', async ({ page }) => {
  // White's roll fills the body with the ivory `g-dice` gradient.
  await page.getByTestId('roll-button').click();
  const fill = await page.getByTestId('die-1').locator('rect').getAttribute('fill');
  expect(fill).toBe('url(#g-dice)');
  await expect(page.getByTestId('die-1')).toHaveAttribute('data-side', 'white');
});
