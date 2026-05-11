import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'desktop-chrome',
      use: { ...devices['Desktop Chrome'] },
      // The iPhone-landscape spec asserts the compact layout's
      // viewport-driven CSS — only meaningful under the iphone-
      // landscape project, which uses a short device profile.
      testIgnore: /iphone\.spec\.ts$/,
    },
    {
      // PRD §3.8: landscape-primary layout. The iPad project runs the
      // landscape variant so the board renders at full design width
      // and touch targets meet the ≥ 44 px PRD §3.9 minimum (Sprint 10
      // / ADR-0012).
      name: 'ipad-safari',
      use: { ...devices['iPad (gen 7) landscape'] },
      testIgnore: /iphone\.spec\.ts$/,
    },
    {
      // ADR-0018: iPhone-landscape compact layout. Activates the
      // `(max-height: 500 px)` media query — header shrinks to 40 px,
      // Roll/Done to 80×36, scoreboard + pip count move into the
      // hamburger menu. Tests live under tests/e2e/iphone.spec.ts.
      name: 'iphone-landscape',
      use: { ...devices['iPhone 14 landscape'] },
      testMatch: /iphone\.spec\.ts$/,
    },
  ],
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
