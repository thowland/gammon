import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Note: `globalThis.crypto` is required by workbox-build's transitive
// `serialize-javascript` and isn't a Node 18 global. The polyfill
// lives in `scripts/build-polyfills.cjs` and is loaded via the
// `NODE_OPTIONS=--require ./scripts/build-polyfills.cjs` set on the
// `build` npm script (so it covers vite + workers + child processes).

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    /**
     * PWA support — ADR-0017.
     *
     * Goal: an installable PWA that works fully offline once added to
     * the iPad Home Screen. The architecture lends itself to this —
     * static SPA, no backend, localStorage persistence — so we just
     * precache the entire built bundle and let the service worker
     * serve it from cache forever (until a new deploy ships).
     *
     * Update strategy: `registerType: 'autoUpdate'` regenerates the
     * SW on every build with a fresh precache manifest. When the user
     * loads the app and a new SW is found, Workbox swaps it in on the
     * next page load — no UI prompt needed for a single-player game.
     *
     * Navigation fallback: any in-app route that 404s falls back to
     * `/index.html` (the SPA's entry). This matches the CloudFront
     * 403/404 → 200 /index.html mapping in `infra/gammon-pwa.yaml`.
     */
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.png',
        'apple-touch-icon.png',
        'icon.svg',
        'icon-192.png',
        'icon-512.png',
        'icon-512-maskable.png',
      ],
      manifest: {
        name: 'Gammon',
        short_name: 'Gammon',
        description: 'Single-player backgammon — human vs computer.',
        theme_color: '#1f2c20',
        background_color: '#0d1410',
        display: 'standalone',
        orientation: 'landscape',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Precache every built asset and the index. Vite emits hashed
        // filenames, so the SW invalidation is automatic per deploy.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        // SPA navigation fallback — any path not in the precache
        // resolves to `/index.html` (the React app handles routing
        // client-side, though Phase 1 has no real routes).
        navigateFallback: '/index.html',
        // Skip the SW's own URL when serving the fallback.
        navigateFallbackDenylist: [/^\/sw\.js$/, /^\/workbox-/],
        // Bump the precache size limit — the bundle is ~260 KB but
        // some PNGs push individual files past the 2 MB default.
        // Keep it modest; warns if anything huge sneaks in.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      devOptions: {
        // Disable the SW in dev — Vite's HMR and SW caching don't
        // play well together. Enable manually if testing offline locally.
        enabled: false,
      },
    }),
  ],
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
});
