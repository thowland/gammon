# ADR-0017 — PWA + AWS static hosting

- **Date:** 2026-05-10
- **Status:** Accepted
- **Phase:** Phase 2 fit-and-finish

## Context

The user wants to install Gammon on his wife's iPad and have it work
fully offline (e.g., on an airplane). The architecture is already a
good fit for a PWA:

- Static SPA, no backend.
- `localStorage` persistence (already client-side, schema-versioned).
- ~261 KB gzipped JS bundle — trivially precacheable.
- iPad already in PRD scope, and the Playwright `ipad-safari` profile
  covers the touch input path.

## Decisions

### 1. PWA via `vite-plugin-pwa` (Workbox)

`vite-plugin-pwa` 1.3 with `registerType: 'autoUpdate'`. Workbox
generates a `sw.js` per build with the precache manifest covering
every emitted asset (`globPatterns: '**/*.{js,css,html,svg,png,ico,webmanifest}'`).
SPA navigation fallback to `/index.html`. Service worker disabled in
`npm run dev` so HMR isn't fighting the cache.

Manifest declares `display: standalone`, `orientation: landscape`,
theme/background colours matching the leather/felt palette, and three
icons (192/512 + 512 maskable for Android). iOS doesn't honour most of
the manifest, so the iOS-specific `<meta>` tags and
`<link rel="apple-touch-icon">` live in `index.html` directly.

### 2. iOS-specific Home Screen plumbing

iPadOS Safari requires its own meta tag set:

- `apple-mobile-web-app-capable=yes` — full-screen, no Safari chrome.
- `apple-mobile-web-app-status-bar-style=black-translucent` — let the
  dark page background flow under the status bar for an immersive
  look.
- `apple-mobile-web-app-title=Gammon` — Home Screen label.
- `<link rel="apple-touch-icon" href="/apple-touch-icon.png">` — the
  180 × 180 icon iOS uses on the Home Screen.

Splash screens (`apple-touch-startup-image`) are device-resolution-
specific and tedious to maintain. We skip them for v1 — iOS shows a
brief black background instead, which is acceptable against our
already-dark theme.

### 3. Icon set generated from one SVG

`public/icon.svg` is the source. `scripts/generate-icons.mjs` (run via
`npm run icons`) uses `sharp` to produce:

- `apple-touch-icon.png` (180 × 180)
- `icon-192.png`, `icon-512.png` (manifest)
- `icon-512-maskable.png` (12 % safe-zone for Android adaptive icons)
- `favicon.png` (32 × 32)

Sharp was chosen over `pwa-asset-generator` because the latter pulls
puppeteer (~150 MB Chromium). Sharp is ~10 MB and produces equivalent
output for our needs.

### 4. AWS static hosting: S3 + CloudFront + ACM + Route53

`infra/gammon-pwa.yaml` is a single-region (us-east-1) CloudFormation
template:

- Private S3 bucket (encrypted, versioned, retain on delete).
- CloudFront distribution with **Origin Access Control** (modern OAC,
  not legacy OAI), HTTP→HTTPS redirect, brotli/gzip compression,
  HTTP/2 + HTTP/3.
- Two cache policies: 1-year immutable for `/assets/*` (Vite emits
  content-hashed filenames), no-cache for `/index.html` and `/sw.js`
  so deploys roll out promptly.
- 403/404 from S3 are rewritten to `/index.html` with HTTP 200 — both
  for SPA routing on hard refreshes and so the SW's precached
  `index.html` works on any path.
- ACM cert for `gammon.beta-site.us` issued in us-east-1 (required
  for CloudFront), DNS-validated against the existing hosted zone.
- Route53 A-alias for the FQDN.

The **HostedZoneId is a parameter** — the user already owns the
`beta-site.us` zone, so the template references it instead of
creating one. (The first-pass agent draft created a duplicate zone;
fixed before commit.)

### 5. Manual `npm run deploy` (not CI)

Per user preference, deployment is a script, not GitHub Actions:

- `scripts/infra-deploy.sh` — `aws cloudformation deploy` with the
  template, parameters fed from env vars (`HOSTED_ZONE_ID` required;
  `STACK_NAME`, `DOMAIN_NAME` defaulted).
- `scripts/deploy.sh` — build → sync hashed assets with `1y immutable`
  → sync everything else with `no-cache` → invalidate the no-cache
  surface.

No AWS credentials in the repo. Both scripts honour the standard
`AWS_PROFILE` env var.

### 6. Node 18 crypto polyfill

Workbox's transitive `serialize-javascript` reads `globalThis.crypto`,
which doesn't exist on Node 18 (added in Node 19). Build fails with
`crypto is not defined`. `scripts/build-polyfills.cjs` shims it from
`node:crypto.webcrypto`; the build script uses
`NODE_OPTIONS="--require ./scripts/build-polyfills.cjs"` so the shim
applies to vite + workers + child processes alike.

### 7. Offline e2e test

`tests/e2e/pwa.spec.ts` proves the SW registers, activates, and
serves the SPA shell when the network is offline — and that a turn is
fully playable in that state. The WebKit project (iPad-Safari)
exercises SW activation but skips the offline reload because
Playwright's headless WebKit emits an internal error on
`page.reload()` while offline (real Safari on a real iPad does the
right thing). The desktop-chrome project covers the offline reload
end-to-end.

A second test asserts the manifest is served at `/manifest.webmanifest`,
declares `display: standalone`, and that the `apple-touch-icon` link
points at the 180 × 180 PNG.

## Architectural-invariant tension and resolution

- **Pure modules untouched.** The PWA setup lives entirely in
  `vite.config.ts`, `index.html`, `public/`, `scripts/`, and `infra/`.
  No changes under `src/rules/`, `src/ai/`, `src/dice/`, or
  `src/state/`.
- **Schema unchanged at v6.** The PWA serves the same bundle that
  reads/writes the same `localStorage` schema.
- **The AI cannot cheat.** N/A — packaging concern only.
- **Pointer events.** N/A — same input pipeline, just delivered via a
  different transport.
- **No doubling cube.** N/A.

## Consequences

- Anyone (the user's wife, in particular) can install Gammon on an
  iPad in three taps from Safari.
- The app works on a plane, in a hotel room with no wifi, on a phone
  with a bad signal — the AI, dice, and persistence all live on the
  device.
- Deploys are a single `npm run deploy`. New versions roll out on the
  next Home Screen launch, no App Store review.
- Adds three runtime/dev deps: `vite-plugin-pwa`, `workbox-window`,
  `sharp`. Production bundle unchanged (the SW is generated at build
  time, not bundled into JS); `dist/` gains `sw.js`,
  `workbox-<hash>.js`, `manifest.webmanifest`, and the icon PNGs.
- One known iOS quirk: Safari's 7-day eviction rule could theoretically
  clear `localStorage` if the app sits unused for a week. Documented
  in `docs/install.md`. Future polish: an export/import button in
  Settings as a backup mechanism.

## Rejected alternatives

- **GitHub Pages / Netlify / Cloudflare Pages.** Simpler than AWS, but
  the user already runs `beta-site.us` in Route53 and prefers the
  AWS-native S3 + CloudFront + ACM stack for consistency with their
  other infra.
- **GitHub Actions auto-deploy.** Adds OIDC role setup and CI
  permissions discussion. Manual `npm run deploy` is enough for a
  side project that ships intermittently.
- **AWS CDK over raw CloudFormation.** Heavier toolchain (cdk init,
  bootstrap, etc.) for a single static-site stack. CloudFormation
  YAML is fine here.
- **`pwa-asset-generator` for icons.** Pulls Puppeteer (~150 MB).
  Sharp does the same job at ~10 MB.
- **Splash screens via `apple-touch-startup-image`.** Tedious — every
  device resolution needs its own PNG. iOS shows a brief black screen
  without them, which against our dark theme is acceptable.
- **Background sync / push notifications.** Out of scope — single-
  player game with no remote anything.
