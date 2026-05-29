/**
 * Theme registry consistency tests (ADR-0023).
 *
 * Every registered theme must implement the full {@link ThemeColors}
 * shape. The grep-style structural tests below catch a theme file
 * that ships with a missing or misspelled key — a silent failure
 * that would otherwise only show as a missing CSS variable at runtime.
 */

import { describe, expect, it } from 'vitest';
import {
  THEMES,
  THEME_LABELS,
  getThemeColors,
  themeColorsToCssVars,
  ALL_CSS_VAR_NAMES,
  CSS_VAR_NAMES,
} from '../../src/themes';
import { ALL_THEME_IDS } from '../../src/state/settings';

describe('Theme registry', () => {
  it('exposes a palette for every id in ALL_THEME_IDS', () => {
    for (const id of ALL_THEME_IDS) {
      expect(THEMES[id], `missing palette for ${id}`).toBeDefined();
    }
  });

  it('exposes a human-readable label for every theme', () => {
    for (const id of ALL_THEME_IDS) {
      expect(typeof THEME_LABELS[id]).toBe('string');
      expect(THEME_LABELS[id].length).toBeGreaterThan(0);
    }
  });

  it('getThemeColors() returns each registered palette', () => {
    for (const id of ALL_THEME_IDS) {
      expect(getThemeColors(id)).toBe(THEMES[id]);
    }
  });
});

describe('Theme palette completeness', () => {
  // Reference list of leaf colour keys derived from the traditional
  // palette — every theme must populate the same set.
  const requiredKeys: ReadonlyArray<string> = Object.values(CSS_VAR_NAMES);

  for (const id of ALL_THEME_IDS) {
    it(`${id} populates every CSS variable`, () => {
      const vars = themeColorsToCssVars(THEMES[id]);
      for (const k of requiredKeys) {
        expect(typeof vars[k], `${id} missing ${k}`).toBe('string');
        expect(vars[k]!.length, `${id} ${k} is empty`).toBeGreaterThan(0);
      }
    });
  }

  it('every variable name in CSS_VAR_NAMES appears in ALL_CSS_VAR_NAMES', () => {
    for (const v of Object.values(CSS_VAR_NAMES)) {
      expect(ALL_CSS_VAR_NAMES).toContain(v);
    }
  });
});

describe('Theme palette distinctness', () => {
  // Soft check: the four themes shouldn't be byte-identical. A typo
  // that swaps two palettes (e.g. modern -> traditional reference)
  // would be caught here.
  it('no two themes share the same selection accent', () => {
    const seen = new Set<string>();
    for (const id of ALL_THEME_IDS) {
      const sel = THEMES[id].accent.selection;
      expect(seen.has(sel), `selection ${sel} duplicated`).toBe(false);
      seen.add(sel);
    }
  });

  it('no two themes share the same frame.light (the most-visible identity colour)', () => {
    // Selection accent + frame light are the two values most distinct
    // between themes. Both white-highlight (#fff) and black-highlight
    // overlap legitimately across some themes (high-contrast and
    // modern both use pure white checkers), so we don't test on those.
    const seen = new Set<string>();
    for (const id of ALL_THEME_IDS) {
      const v = THEMES[id].frame.light;
      expect(seen.has(v), `${id} duplicates frame.light ${v}`).toBe(false);
      seen.add(v);
    }
  });
});
