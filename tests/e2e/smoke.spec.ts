import { test, expect } from '@playwright/test';

test('landing page loads with expected title and the header chrome (ADR-0016)', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Gammon');
  await expect(page.getByTestId('gammon-header')).toBeVisible();
  await expect(page.getByTestId('board-svg')).toBeVisible();
});
