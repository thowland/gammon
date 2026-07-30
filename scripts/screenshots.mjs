/**
 * Capture theme screenshots for the README.
 *
 * Loads the built app (served by `npm run preview`), reads the
 * app-generated initial GameState, then for each theme re-seeds
 * localStorage with a rolled-dice position in that theme and captures a
 * viewport screenshot. Deterministic — same dice + board every run.
 *
 * Usage:
 *   npm run preview &          # serve dist on :4173
 *   node scripts/screenshots.mjs
 *
 * Output: docs/screenshots/theme-<id>.png
 */
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'screenshots');
const STORAGE_KEY = 'gammon:gameState';

const THEMES = [
  ['traditional', 'Classic'],
  ['high-contrast', 'High contrast'],
  ['modern', 'Modern'],
  ['dark', 'Dark'],
];

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1200, height: 780 },
  deviceScaleFactor: 2,
});
const page = await context.newPage();

// First load lets the app build + persist a valid initial GameState.
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForSelector('[data-testid="gammon-header"]');
// NOTE: the page.evaluate/waitForFunction callbacks below run in the browser
// context, so `globalThis.localStorage` / `globalThis.document` are the page's.
await page.waitForFunction((k) => globalThis.localStorage.getItem(k) !== null, STORAGE_KEY);
const base = await page.evaluate(
  (k) => JSON.parse(globalThis.localStorage.getItem(k)),
  STORAGE_KEY
);

for (const [id, label] of THEMES) {
  // Same board + dice for every theme so the shots differ only by palette.
  const seeded = {
    ...base,
    dice: { d1: 6, d2: 3 },
    diceRemaining: [6, 3],
    previousDice: null,
    selection: null,
    turnSnapshots: [{ board: base.board, diceRemaining: [6, 3] }],
    settings: { ...base.settings, theme: id, pipCountVisible: true },
  };
  await page.evaluate(
    ([k, v]) => globalThis.localStorage.setItem(k, JSON.stringify(v)),
    [STORAGE_KEY, seeded]
  );
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="gammon-header"]');
  await page.waitForFunction(
    (t) => globalThis.document.documentElement.getAttribute('data-theme') === t,
    id
  );
  await page.waitForTimeout(500); // let slides / dice settle
  const file = join(OUT, `theme-${id}.png`);
  await page.screenshot({ path: file });
  console.log(`captured ${label} -> ${file}`);
}

await browser.close();
console.log('done');
