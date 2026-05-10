/**
 * Colour contrast and colourblindness verification — Sprint 10.
 *
 * Pure module utilities for verifying that the active theme's adjacent
 * meaningful colour pairs (e.g., white-checker vs black-checker, light
 * point vs dark point) maintain sufficient luminance separation for
 * WCAG AA non-text contrast (≥ 3.0:1) and remain distinguishable under
 * the two most common colourblindness types: deuteranopia and
 * protanopia.
 *
 * **Why luminance contrast only?** Hue-based discrimination breaks down
 * under red-green colourblindness; luminance contrast survives. The
 * traditional palette was authored to differ in luminance as well as
 * hue — this module's tests guard the property at lint time.
 *
 * No DOM, no React; safe to import anywhere.
 */

/** Parse a `#rrggbb` string into its three 8-bit RGB components. */
export function parseHex(hex: string): { r: number; g: number; b: number } {
  const cleaned = hex.replace(/^#/, '');
  if (cleaned.length === 3) {
    // Short form `#rgb` -> `#rrggbb`.
    const r = parseInt(cleaned[0]! + cleaned[0]!, 16);
    const g = parseInt(cleaned[1]! + cleaned[1]!, 16);
    const b = parseInt(cleaned[2]! + cleaned[2]!, 16);
    return { r, g, b };
  }
  if (cleaned.length !== 6) {
    throw new Error(`parseHex: expected #rgb or #rrggbb, got "${hex}"`);
  }
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    throw new Error(`parseHex: invalid hex "${hex}"`);
  }
  return { r, g, b };
}

/** sRGB -> linear RGB for the WCAG luminance formula. */
function channelLinear(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/**
 * Relative luminance per WCAG 2.x. Result is in [0, 1] where 0 is
 * black and 1 is white.
 */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = parseHex(hex);
  const rl = channelLinear(r);
  const gl = channelLinear(g);
  const bl = channelLinear(b);
  return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
}

/**
 * WCAG contrast ratio between two colours. Returns a number in [1, 21].
 *
 * The WCAG AA non-text threshold is 3.0:1. AA text threshold is 4.5:1.
 * Our adjacency tests target 3.0:1 (PRD §3.9 — the board is graphical).
 */
export function contrastRatio(hexA: string, hexB: string): number {
  const la = relativeLuminance(hexA);
  const lb = relativeLuminance(hexB);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Brettel-Viénot-Mollon style colourblindness simulator.
 *
 * The full BVM algorithm projects sRGB onto two half-planes in LMS-
 * colour-space; a faithful implementation involves matrix math over
 * cone-response basis vectors. The tests in this codebase do not need
 * full perceptual fidelity — they need a stable, deterministic
 * approximation that collapses red and green channels under the
 * appropriate types so contrast under simulation can be sanity-
 * checked.
 *
 * The simplified projection below uses the daltonisation matrices
 * from the cudless-colour libraries (close to Machado et al. 2009 at
 * severity = 1.0) for the two red-green types we care about. For
 * Phase 1 this is documented as "approximate" — the principal use is
 * verifying that *no two adjacent meaningful colours collapse to the
 * same luminance under simulation*, which is the colour-blindness-
 * safe property we authored the palette around (ADR-0011 / ADR-0012).
 */
export type ColourblindType = 'deuteranopia' | 'protanopia';

const DEUTERANOPIA_MATRIX = [
  [0.367, 0.861, -0.228],
  [0.28, 0.673, 0.047],
  [-0.012, 0.043, 0.969],
] as const;

const PROTANOPIA_MATRIX = [
  [0.152, 1.053, -0.205],
  [0.115, 0.786, 0.099],
  [-0.004, -0.048, 1.052],
] as const;

function matmul(
  m: readonly (readonly number[])[],
  rgb: readonly [number, number, number]
): [number, number, number] {
  const r = m[0]![0]! * rgb[0] + m[0]![1]! * rgb[1] + m[0]![2]! * rgb[2];
  const g = m[1]![0]! * rgb[0] + m[1]![1]! * rgb[1] + m[1]![2]! * rgb[2];
  const b = m[2]![0]! * rgb[0] + m[2]![1]! * rgb[1] + m[2]![2]! * rgb[2];
  return [r, g, b];
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}

function toHex(r: number, g: number, b: number): string {
  const ri = Math.round(clamp(r, 0, 255));
  const gi = Math.round(clamp(g, 0, 255));
  const bi = Math.round(clamp(b, 0, 255));
  return `#${ri.toString(16).padStart(2, '0')}${gi
    .toString(16)
    .padStart(2, '0')}${bi.toString(16).padStart(2, '0')}`;
}

/** Apply a colourblindness simulation to a hex colour. */
export function simulateColourblind(hex: string, type: ColourblindType): string {
  const { r, g, b } = parseHex(hex);
  const matrix = type === 'deuteranopia' ? DEUTERANOPIA_MATRIX : PROTANOPIA_MATRIX;
  const [sr, sg, sb] = matmul(matrix, [r, g, b]);
  return toHex(sr, sg, sb);
}

/**
 * Contrast ratio under colourblind simulation. Useful for asserting
 * that two colours which are intended to be visually distinct remain
 * distinguishable under a given colourblind type.
 */
export function contrastUnderColourblind(
  hexA: string,
  hexB: string,
  type: ColourblindType
): number {
  return contrastRatio(simulateColourblind(hexA, type), simulateColourblind(hexB, type));
}
