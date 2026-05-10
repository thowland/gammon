import { test, expect } from '@playwright/test';

/**
 * PWA offline behaviour — ADR-0017.
 *
 * Verifies the precache service worker:
 *   1. Registers and activates on first load.
 *   2. Serves the SPA shell from cache when the network is offline.
 *   3. Lets the user roll the dice and play a move while offline
 *      (the rules engine, AI, and persistence are all client-side
 *      so this Just Works once the bundle is cached).
 *
 * The Playwright config runs `npm run preview`, which serves the
 * built `dist/` — i.e. the production bundle including the SW.
 *
 * Note: `prefers-reduced-motion: reduce` is set so the AI's
 * 1200 ms-per-move cycle doesn't make this test slow. The test
 * still exercises a real user move; only the visual transition
 * timing is short-circuited.
 */

test.describe('PWA offline shell', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('service worker registers and the page works offline after first load', async ({
    page,
    context,
    browserName,
  }) => {
    // Playwright's WebKit channel emits an internal error on
    // `page.reload()` while the context is offline, even when the SW
    // would happily serve from cache. Real Safari on a real iPad does
    // the right thing — this is purely a headless-WebKit quirk. Skip
    // the offline reload step on webkit; the desktop-chrome run
    // exercises the SW path end-to-end.
    const skipOfflineReload = browserName === 'webkit';
    // First load — SW registers and precaches every asset.
    await page.goto('/');
    await expect(page.getByTestId('board-svg')).toBeVisible();

    // Wait for the SW to be fully activated. `serviceWorker.ready`
    // resolves as soon as an active worker is set, but the state can
    // still be `activating` for a beat — poll until it flips.
    const activated = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return null;
      const reg = await navigator.serviceWorker.ready;
      const active = reg.active;
      if (!active) return { state: null };
      if (active.state === 'activated') return { state: 'activated' };
      return new Promise<{ state: string }>((resolve) => {
        const onChange = (): void => {
          if (active.state === 'activated') {
            active.removeEventListener('statechange', onChange);
            resolve({ state: 'activated' });
          }
        };
        active.addEventListener('statechange', onChange);
        // Safety timeout — resolve with whatever state we have.
        setTimeout(() => resolve({ state: active.state }), 5000);
      });
    });
    expect(activated).not.toBeNull();
    expect(activated?.state).toBe('activated');

    if (!skipOfflineReload) {
      // Drop the network and reload — the SW must serve every asset
      // from cache.
      await context.setOffline(true);
      await page.reload({ waitUntil: 'load' });

      // Board still renders.
      await expect(page.getByTestId('board-svg')).toBeVisible();
      await expect(page.getByTestId('roll-button')).toBeVisible();

      // And a turn is fully playable offline (rules + AI + persistence
      // are all client-side).
      await page.getByTestId('roll-button').click();
      // After the roll, either the Done button appears (legal play
      // available) or the AI takes over (sideToMove flipped on a dance).
      // Either outcome proves the app's reactor and reducer are alive.
      const doneOrAiTurn = page
        .getByTestId('done-button')
        .or(page.getByTestId('side-to-move').filter({ hasText: /Computer/ }));
      await expect(doneOrAiTurn.first()).toBeVisible({ timeout: 5_000 });

      await context.setOffline(false);
    }
  });

  test('manifest is served and links the expected icons', async ({ page, request }) => {
    await page.goto('/');
    // Pull the manifest the browser fetched and check the iOS-relevant
    // bits: name, display=standalone, the three icon sizes.
    const res = await request.get('/manifest.webmanifest');
    expect(res.status()).toBe(200);
    const manifest = await res.json();
    expect(manifest.name).toBe('Gammon');
    expect(manifest.display).toBe('standalone');
    const sizes = (manifest.icons ?? []).map((i: { sizes: string }) => i.sizes).sort();
    expect(sizes).toEqual(['192x192', '512x512', '512x512']);
    // The apple-touch-icon link tag should point to the 180x180 PNG
    // (manifests aren't honoured by iOS; the link tag is).
    const apple = await page.locator('link[rel="apple-touch-icon"]').first().getAttribute('href');
    expect(apple).toBe('/apple-touch-icon.png');
  });
});
