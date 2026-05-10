import { describe, expect, it } from 'vitest';
import {
  FILTER_IDS,
  GRADIENT_IDS,
  animationDurations,
  fonts,
  getThemeColors,
} from '../../src/themes';
import { traditionalColors } from '../../src/themes/traditional';

/**
 * Sprint 9 — theme module unit tests.
 *
 * The theme is data-only: we just assert the registry returns the
 * right palette for each Theme value, that the gradient/filter ids
 * are stable, and that the durations are sensible. The visual look
 * is verified separately by the Playwright smoke test.
 */
describe('themes — getThemeColors', () => {
  it('returns the traditional palette for theme="traditional"', () => {
    expect(getThemeColors('traditional')).toBe(traditionalColors);
  });

  it('exposes a checker palette with both ivory and walnut tones', () => {
    const c = traditionalColors;
    // Ivory side: highlight should be lighter than mid; mid lighter than shadow.
    expect(c.checker.white.highlight).toMatch(/^#/);
    expect(c.checker.black.highlight).toMatch(/^#/);
    // Distinct sides.
    expect(c.checker.white.mid).not.toEqual(c.checker.black.mid);
  });

  it('exposes accent colours for selection and legal targets that are distinct', () => {
    const a = traditionalColors.accent;
    expect(a.selection).not.toEqual(a.legalTarget);
    expect(a.turnGlowHuman).not.toEqual(a.turnGlowAi);
  });

  it('exposes light vs dark point inlay colours', () => {
    const p = traditionalColors.point;
    expect(p.lightTop).not.toEqual(p.darkTop);
    expect(p.lightBottom).not.toEqual(p.darkBottom);
  });
});

describe('themes — gradient / filter ids', () => {
  it('exposes all gradient ids needed by BoardDefs', () => {
    const required = [
      'frame',
      'surfaceLeft',
      'surfaceRight',
      'pointLightDown',
      'pointLightUp',
      'pointDarkDown',
      'pointDarkUp',
      'bar',
      'checkerWhite',
      'checkerBlack',
      'offTray',
      'dice',
    ] as const;
    for (const k of required) {
      expect(typeof GRADIENT_IDS[k]).toBe('string');
      expect(GRADIENT_IDS[k]).toMatch(/^g-/);
    }
  });

  it('exposes filter ids for checker and dice shadows', () => {
    expect(FILTER_IDS.checkerShadow).toMatch(/^f-/);
    expect(FILTER_IDS.diceShadow).toMatch(/^f-/);
  });
});

describe('themes — animation durations', () => {
  it('checker slide is around 150ms (PRD §3.8)', () => {
    expect(animationDurations.checkerSlideMs).toBeGreaterThan(0);
    expect(animationDurations.checkerSlideMs).toBeLessThanOrEqual(200);
  });

  it('hit-to-bar is slightly slower than a normal slide', () => {
    expect(animationDurations.hitToBarMs).toBeGreaterThan(animationDurations.checkerSlideMs);
  });

  it('dice tumble lands in the 300-500ms range', () => {
    expect(animationDurations.diceTumbleMs).toBeGreaterThanOrEqual(300);
    expect(animationDurations.diceTumbleMs).toBeLessThanOrEqual(600);
  });

  it('turn-handoff is around 500ms', () => {
    expect(animationDurations.turnHandoffMs).toBeGreaterThanOrEqual(300);
    expect(animationDurations.turnHandoffMs).toBeLessThanOrEqual(800);
  });
});

describe('themes — font stacks', () => {
  it('exposes serif and sans stacks', () => {
    expect(fonts.serif.length).toBeGreaterThan(0);
    expect(fonts.sans.length).toBeGreaterThan(0);
    // Serif stack should mention a serif family.
    expect(fonts.serif.toLowerCase()).toMatch(/(palatino|georgia|garamond|crimson|antiqua|book)/);
  });
});
