import { test, expect } from '@playwright/test';

test('landing page loads with expected title and the Gammon heading', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Gammon');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gammon');
});
