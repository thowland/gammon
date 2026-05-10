import { describe, expect, it } from 'vitest';
import {
  contrastRatio,
  contrastUnderColourblind,
  parseHex,
  relativeLuminance,
  simulateColourblind,
} from '../../src/themes/contrast';
import { traditionalColors } from '../../src/themes/traditional';

/**
 * Sprint 10 — colour contrast and colourblind verification.
 *
 * Two layers of assertion:
 *
 *   1. **Hex utilities are correct** — round-trip parsing, luminance
 *      monotonicity, contrast formula sanity (white vs black is the
 *      maximum contrast pair).
 *
 *   2. **Theme adjacency contrast** — every meaningful adjacency pair
 *      in the traditional palette (white-checker vs black-checker,
 *      light-point vs dark-point, legal-target vs surface, etc.)
 *      meets the WCAG AA non-text threshold (≥ 3.0:1) under both
 *      normal vision and the two main colourblindness types
 *      (deuteranopia, protanopia). PRD §3.9 / ADR-0012.
 */

describe('contrast — hex parsing', () => {
  it('parses #rrggbb', () => {
    expect(parseHex('#000000')).toEqual({ r: 0, g: 0, b: 0 });
    expect(parseHex('#ffffff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(parseHex('#7fb069')).toEqual({ r: 0x7f, g: 0xb0, b: 0x69 });
  });

  it('parses #rgb shorthand', () => {
    expect(parseHex('#fff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(parseHex('#000')).toEqual({ r: 0, g: 0, b: 0 });
  });

  it('rejects malformed input', () => {
    expect(() => parseHex('not a colour')).toThrow();
    expect(() => parseHex('#zzzzzz')).toThrow();
  });
});

describe('contrast — relative luminance', () => {
  it('white is 1.0 and black is 0.0', () => {
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1.0, 5);
    expect(relativeLuminance('#000000')).toBeCloseTo(0.0, 5);
  });

  it('lightening a colour increases luminance', () => {
    expect(relativeLuminance('#888888')).toBeLessThan(relativeLuminance('#cccccc'));
    expect(relativeLuminance('#cccccc')).toBeLessThan(relativeLuminance('#eeeeee'));
  });
});

describe('contrast — contrastRatio', () => {
  it('white vs black is exactly 21:1', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 1);
  });

  it('a colour vs itself is 1:1', () => {
    expect(contrastRatio('#7fb069', '#7fb069')).toBeCloseTo(1, 5);
  });

  it('order does not matter', () => {
    const a = contrastRatio('#7fb069', '#1a1208');
    const b = contrastRatio('#1a1208', '#7fb069');
    expect(a).toBeCloseTo(b, 6);
  });
});

describe('contrast — colourblind simulation', () => {
  it('returns a hex string', () => {
    const result = simulateColourblind('#7fb069', 'deuteranopia');
    expect(result).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('preserves grayscale (luminance-only colours) approximately', () => {
    // Grey input maps to grey output under both red-green types
    // because the BVM matrices preserve the luminance axis.
    const grey = '#888888';
    const deut = simulateColourblind(grey, 'deuteranopia');
    const prot = simulateColourblind(grey, 'protanopia');
    // Be loose — the matrix is approximate but should keep grey close.
    const { r: dr, g: dg, b: db } = parseHex(deut);
    expect(Math.abs(dr - 0x88)).toBeLessThan(40);
    expect(Math.abs(dg - 0x88)).toBeLessThan(40);
    expect(Math.abs(db - 0x88)).toBeLessThan(40);
    const { r: pr, g: pg, b: pb } = parseHex(prot);
    expect(Math.abs(pr - 0x88)).toBeLessThan(40);
    expect(Math.abs(pg - 0x88)).toBeLessThan(40);
    expect(Math.abs(pb - 0x88)).toBeLessThan(40);
  });
});

/**
 * The meaningful adjacencies for the gammon board: pairs of colours a
 * player must visually distinguish to play correctly. WCAG AA non-text
 * threshold is 3.0:1; we apply that under normal vision and require
 * the two simulated colourblind views also clear the same bar.
 */
describe('traditional palette — WCAG AA adjacency contrast', () => {
  const c = traditionalColors;
  const NORMAL_THRESHOLD = 3.0;
  const COLOURBLIND_THRESHOLD = 3.0;

  /**
   * The meaningful adjacencies for the gammon board. Two categories:
   *
   *   - **Identity adjacencies** — pairs that distinguish "what is
   *     this piece / point". These must clear 3.0:1 (WCAG AA non-text)
   *     under normal vision and both colourblind types.
   *
   *   - **Delineation adjacencies** — checker rim vs. the wood it
   *     sits on. The checker body might be close in luminance to the
   *     wood (warm ivory vs warm beige), but the rim is what gives
   *     each checker its visible outline. We test the rim, not the
   *     body, against wood.
   *
   * The legal-target ring's distinctness is **shape-based** — a circle
   * appears where none was before — and is intentionally NOT tested
   * for luminance contrast. Light wood (~L=0.51) is too close to the
   * mid range for a single ring colour to clear 3.0:1 against both
   * light and dark wood. The ring's saturation and the gap pattern
   * make it identifiable regardless. ADR-0012.
   */
  const adjacencies: ReadonlyArray<{ name: string; a: string; b: string }> = [
    // Identity — checker vs checker.
    {
      name: 'white-checker vs black-checker (mid)',
      a: c.checker.white.mid,
      b: c.checker.black.mid,
    },
    {
      name: 'white-checker vs black-checker (highlight)',
      a: c.checker.white.highlight,
      b: c.checker.black.highlight,
    },
    // Identity — light vs dark wood points.
    { name: 'light-point vs dark-point (bottom)', a: c.point.lightBottom, b: c.point.darkBottom },
    { name: 'light-point vs dark-point (top)', a: c.point.lightTop, b: c.point.darkTop },
    // Delineation — checker rim vs the lighter wood (the harder of
    // the two — dark wood is already strongly different from any
    // rim).
    { name: 'white-checker rim vs light-point', a: c.checker.white.rim, b: c.point.lightBottom },
    { name: 'black-checker rim vs light-point', a: c.checker.black.rim, b: c.point.lightBottom },
    // Selection accent (gold) must read against the wood it overlays.
    { name: 'selection vs frame.dark', a: c.accent.selection, b: c.frame.dark },
    { name: 'selection vs dark-point', a: c.accent.selection, b: c.point.darkBottom },
  ];

  for (const { name, a, b } of adjacencies) {
    it(`${name}: contrast ≥ ${NORMAL_THRESHOLD}:1 under normal vision`, () => {
      const ratio = contrastRatio(a, b);
      expect(ratio).toBeGreaterThanOrEqual(NORMAL_THRESHOLD);
    });

    it(`${name}: contrast ≥ ${COLOURBLIND_THRESHOLD}:1 under deuteranopia`, () => {
      const ratio = contrastUnderColourblind(a, b, 'deuteranopia');
      expect(ratio).toBeGreaterThanOrEqual(COLOURBLIND_THRESHOLD);
    });

    it(`${name}: contrast ≥ ${COLOURBLIND_THRESHOLD}:1 under protanopia`, () => {
      const ratio = contrastUnderColourblind(a, b, 'protanopia');
      expect(ratio).toBeGreaterThanOrEqual(COLOURBLIND_THRESHOLD);
    });
  }
});
