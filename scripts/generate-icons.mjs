#!/usr/bin/env node
/**
 * Generate the PWA icon set from `public/icon.svg`.
 *
 * Outputs PNGs into `public/` so Vite copies them as-is into `dist/`:
 *
 *   - apple-touch-icon.png      (180×180 — iOS Home Screen)
 *   - icon-192.png              (192×192 — manifest)
 *   - icon-512.png              (512×512 — manifest, splash)
 *   - icon-512-maskable.png     (512×512 — manifest maskable, Android)
 *   - favicon.png               (32×32  — browser tab)
 *
 * The maskable variant pads the artwork with 12% safe-zone margin so
 * platforms that crop the icon to a circle / squircle don't clip the
 * triangles. Other sizes use the source SVG verbatim (it already has
 * its own rounded background).
 *
 * Run via `npm run icons` after editing `public/icon.svg`.
 */

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const srcSvg = resolve(root, 'public/icon.svg');
const outDir = resolve(root, 'public');

const svg = readFileSync(srcSvg);

/**
 * Standard renderings — full-bleed (the SVG paints its own rounded
 * background; iOS will round the corners again on Home Screen).
 */
const standard = [
  { name: 'apple-touch-icon.png', size: 180 },
  { name: 'icon-192.png', size: 192 },
  { name: 'icon-512.png', size: 512 },
  { name: 'favicon.png', size: 32 },
];

await Promise.all(
  standard.map(({ name, size }) =>
    sharp(svg, { density: 384 })
      .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 9 })
      .toFile(resolve(outDir, name))
  )
);

/**
 * Maskable variant — shrink the artwork to 76% and centre on a
 * background-coloured square so platforms that aggressively crop the
 * icon don't clip the triangles. The background colour matches the
 * SVG's leather/felt centre so the padding is invisible.
 */
const maskableSize = 512;
const innerSize = Math.round(maskableSize * 0.76);
const offset = Math.round((maskableSize - innerSize) / 2);
const inner = await sharp(svg, { density: 512 })
  .resize(innerSize, innerSize, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toBuffer();

await sharp({
  create: {
    width: maskableSize,
    height: maskableSize,
    channels: 4,
    // #1a2418 — the centre of the SVG's radial bg gradient. The same
    // palette used in styles.css `--gammon-page-bg-start` zone.
    background: { r: 26, g: 36, b: 24, alpha: 1 },
  },
})
  .composite([{ input: inner, top: offset, left: offset }])
  .png({ compressionLevel: 9 })
  .toFile(resolve(outDir, 'icon-512-maskable.png'));

console.log('Generated icon set in public/:');
for (const { name, size } of standard) {
  console.log(`  ${name} (${size}×${size})`);
}
console.log(`  icon-512-maskable.png (${maskableSize}×${maskableSize}, 12% safe-zone)`);
