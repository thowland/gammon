# Gammon — install & deploy guide

This is a Progressive Web App (PWA) hosted as a static site on AWS. The
goal is to install it on an iPad so it launches like a native app and
plays fully offline (airplane mode, no wifi, etc.).

This guide covers two flows:

1. **Installing on an iPad** — what your wife does once, after a deploy.
2. **Deploying** — what you do to publish a new version.

---

## 1. Installing on an iPad

After the site is deployed (see §2 below), the URL is
**https://gammon.beta-site.us**.

To add it to the Home Screen so it launches like a native app:

1. Open **Safari** on the iPad (not Chrome — only Safari can install a
   PWA on iOS/iPadOS).
2. Visit `https://gammon.beta-site.us` over wifi.
3. Tap the **Share** button (square with up arrow) in the toolbar.
4. Scroll down and tap **Add to Home Screen**.
5. Confirm the name (defaults to "Gammon") and tap **Add**.

A "Gammon" icon now lives on the Home Screen. Tapping it launches the
app full-screen with no Safari chrome.

### Going offline

After the first launch, the service worker has cached the full app.
From then on, the icon works **with no network** — the AI, dice, rules,
and saved games all live on the iPad itself. Airplane mode, weak hotel
wifi, planes, etc. all work.

### Update behaviour

When you deploy a new version (§2), the running PWA picks it up on the
next launch automatically. No App Store, no prompt, no manual refresh.

### One caveat — Safari's 7-day rule

iPadOS Safari will clear a PWA's `localStorage` if the app hasn't been
opened in 7 consecutive days. **Once it's added to the Home Screen and
opened reasonably often, this rule does not apply** to it — but be
aware that a long-abandoned match could in theory be lost. (Future
polish: Settings → Export game adds a backup button.)

---

## 2. Deploying

Hosting stack: private S3 bucket → CloudFront (with HTTPS via ACM) →
Route53 alias at `gammon.beta-site.us`. All in `us-east-1`. The
template lives at `infra/gammon-pwa.yaml`.

> **For the full deploy walkthrough — IAM permissions, AWS CLI setup,
> first-time provisioning, troubleshooting, cost estimate, teardown —
> see [`AWS-DEPLOY.md`](./AWS-DEPLOY.md).** What follows is a quick
> reference.

### One-time setup (provisioning the AWS resources)

Copy the deploy config template and fill in your AWS profile + Route 53
hosted zone id (find the id with
`aws route53 list-hosted-zones --query "HostedZones[?Name=='beta-site.us.'].Id" --output text`):

```bash
cp deploy.env.example deploy.env
# edit deploy.env
npm run infra:deploy
```

This:

- Creates the S3 bucket (private, OAC-only access).
- Provisions an ACM cert and waits for DNS validation (a CNAME is
  auto-written into the hosted zone — typically resolves in 1-2
  minutes, sometimes longer on first use).
- Creates the CloudFront distribution (HTTPS, HTTP→HTTPS redirect, SPA
  fallback for 403/404 → `/index.html`, separate cache policies for
  hashed assets vs `index.html`/`sw.js`).
- Writes the Route53 A-alias from `gammon.beta-site.us` to the
  distribution.
- Prints stack outputs (BucketName, DistributionId, etc.).

If ACM validation hangs, check that the DomainName parameter exactly
matches the hosted zone (no trailing dots, no typos), and that the
`HostedZoneId` corresponds to that zone.

### Routine deploys (pushing a new build)

```bash
npm run deploy
```

This:

1. Runs `npm run build` (produces `dist/`).
2. Reads `BucketName` and `DistributionId` from the stack outputs.
3. Syncs `dist/assets/` to S3 with a 1-year immutable cache header
   (safe because Vite emits content-hashed filenames).
4. Syncs everything else (`index.html`, `sw.js`, manifest, icons) with
   `no-cache, no-store, must-revalidate` so updates roll out promptly.
5. Issues a CloudFront invalidation for `/index.html`, `/sw.js`,
   `/manifest.webmanifest`, `/registerSW.js`, `/workbox-*.js`.

The first invalidation typically clears in 30-60 seconds. The PWA on
the iPad picks up the new bundle on the next launch (the SW does a
background fetch of `sw.js`, sees the new precache manifest, and swaps
in on the page-load after that).

### Skipping the build (deploying an existing `dist/`)

```bash
SKIP_BUILD=1 npm run deploy
```

Useful when iterating on the deploy script itself, or when you've
just run `npm test:e2e` (which builds as a side effect).

### Picking an AWS profile

Both scripts honour the standard `AWS_PROFILE` env var:

```bash
AWS_PROFILE=personal HOSTED_ZONE_ID=Z123 npm run infra:deploy
AWS_PROFILE=personal npm run deploy
```

---

## 3. Where game state lives

Saved games and stats live in `localStorage` on the device (key
`gammon:gameState`). They survive Home Screen launches, reboots, and
PWA updates. They do **not** sync between devices — each iPad has its
own.

Schema is versioned (`SCHEMA_VERSION` in `src/state/game.ts`). On a
breaking change we bump the version and `loadGame` discards
incompatible saves on load (the schema-history line in `game.ts` keeps
the running log of bumps).

---

## 4. Local development

The PWA service worker is **disabled in dev** so HMR works. To preview
the PWA exactly as deployed:

```bash
npm run build
npm run preview
```

Then open `http://localhost:4173`. The SW registers and the app works
offline (test by opening DevTools → Application → Service Workers →
"Offline" checkbox, then reload).
