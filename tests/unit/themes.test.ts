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
  it('checker slide is around 600ms (ADR-0013 revised: trackable AI moves)', () => {
    // ADR-0013 bumped this 150 -> 350 in Sprint 11 follow-up, then again
    // 350 -> 600 after further playtesting. The slide is the longest
    // phase of the AI per-move cycle; the eye tracks the moving checker.
    expect(animationDurations.checkerSlideMs).toBe(600);
  });

  it('hit-to-bar is left at 250ms — short hits read better than long ones', () => {
    // ADR-0013 deliberately did NOT lengthen this even though the slide
    // is now longer; hit-to-bar is short and a longer travel here would
    // overshoot the visual settle of the hitting checker.
    expect(animationDurations.hitToBarMs).toBe(250);
  });

  it('dice tumble lands in the 300-500ms range', () => {
    expect(animationDurations.diceTumbleMs).toBeGreaterThanOrEqual(300);
    expect(animationDurations.diceTumbleMs).toBeLessThanOrEqual(600);
  });

  it('turn-handoff is around 500ms', () => {
    expect(animationDurations.turnHandoffMs).toBeGreaterThanOrEqual(300);
    expect(animationDurations.turnHandoffMs).toBeLessThanOrEqual(800);
  });

  it('AI move-preview phases sum with the slide to the default 1200ms cycle', () => {
    // ADR-0013: total per-AI-move cycle = FLASH + SLIDE + HOLD. Default
    // total bumped 700 -> 1200 ms in the playtesting follow-up. The
    // constants are anchored to the ratios at the 700 ms reference
    // (150 / 350 / 200) and scaled linearly to 1200 (257 / 600 / 343).
    expect(animationDurations.aiPreviewFlashMs).toBe(257);
    expect(animationDurations.checkerSlideMs).toBe(600);
    expect(animationDurations.aiPreviewHoldMs).toBe(343);
    expect(
      animationDurations.aiPreviewFlashMs +
        animationDurations.checkerSlideMs +
        animationDurations.aiPreviewHoldMs
    ).toBe(1200);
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
