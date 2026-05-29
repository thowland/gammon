/**
 * Theme → CSS variable mapping — ADR-0023.
 *
 * Every colour in {@link ThemeColors} is mirrored as a CSS custom
 * property on `:root` so the SVG and CSS layers can read it without
 * importing the theme module. {@link themeColorsToCssVars} converts a
 * `ThemeColors` object into the variable map; the `useThemeEffect`
 * hook applies that map to `document.documentElement` at runtime, so
 * switching themes is a 38-`setProperty` call — no React re-render
 * required by the board itself.
 *
 * **How to add a new theme:**
 *   1. Write `src/themes/<name>.ts` exporting a `ThemeColors`.
 *   2. Register it in `src/themes/index.ts` (`THEMES` map + `Theme` union).
 *   3. Widen `Theme` in `src/state/settings.ts`.
 *   4. SettingsPanel's selector picks it up automatically.
 *
 * No CSS edits needed — the helper here is the single conversion
 * point. Adding a new colour to `ThemeColors` requires one new
 * variable name here plus one new `:root` default in styles.css and
 * the JSX consumer.
 */

import type { ThemeColors } from './traditional';

/**
 * Stable CSS variable names used across the theming system. Other
 * code paths reference these strings; keep them as a typed constant
 * so a rename in one place stays consistent everywhere.
 */
export const CSS_VAR_NAMES = {
  bgStart: '--gammon-bg-start',
  bgEnd: '--gammon-bg-end',
  frameLight: '--gammon-frame-light',
  frameMid: '--gammon-frame-mid',
  frameDark: '--gammon-frame-dark',
  surfaceLight: '--gammon-surface-light',
  surfaceDark: '--gammon-surface-dark',
  pointLightTop: '--gammon-point-light-top',
  pointLightBottom: '--gammon-point-light-bottom',
  pointDarkTop: '--gammon-point-dark-top',
  pointDarkBottom: '--gammon-point-dark-bottom',
  pointLabel: '--gammon-point-label-color',
  barStart: '--gammon-bar-start',
  barMid: '--gammon-bar-mid',
  barEnd: '--gammon-bar-end',
  checkerWhiteHighlight: '--gammon-checker-white-highlight',
  checkerWhiteMid: '--gammon-checker-white-mid',
  checkerWhiteShadow: '--gammon-checker-white-shadow',
  checkerWhiteRim: '--gammon-checker-white-rim',
  checkerWhiteLabel: '--gammon-checker-white-label',
  checkerBlackHighlight: '--gammon-checker-black-highlight',
  checkerBlackMid: '--gammon-checker-black-mid',
  checkerBlackShadow: '--gammon-checker-black-shadow',
  checkerBlackRim: '--gammon-checker-black-rim',
  checkerBlackLabel: '--gammon-checker-black-label',
  offTrayStart: '--gammon-off-tray-start',
  offTrayEnd: '--gammon-off-tray-end',
  offTrayInner: '--gammon-off-tray-inner',
  accentSelection: '--gammon-accent-selection',
  accentLegalTarget: '--gammon-accent-legal-target',
  accentTurnGlowHuman: '--gammon-accent-turn-glow-human',
  accentTurnGlowAi: '--gammon-accent-turn-glow-ai',
  dialogBgStart: '--gammon-dialog-bg-start',
  dialogBgEnd: '--gammon-dialog-bg-end',
  dialogText: '--gammon-dialog-text',
  diceWhiteStart: '--gammon-dice-white-start',
  diceWhiteEnd: '--gammon-dice-white-end',
  diceWhitePip: '--gammon-dice-white-pip',
  diceWhiteBorder: '--gammon-dice-white-border',
  diceBlackStart: '--gammon-dice-black-start',
  diceBlackEnd: '--gammon-dice-black-end',
  diceBlackPip: '--gammon-dice-black-pip',
  diceBlackBorder: '--gammon-dice-black-border',
} as const;

/**
 * All CSS variable names — useful for tests that confirm every key
 * is defined and for the hook that resets variables on theme change.
 */
export const ALL_CSS_VAR_NAMES: ReadonlyArray<string> = Object.values(CSS_VAR_NAMES);

/**
 * Convert a `ThemeColors` palette to its CSS-variable map, ready to
 * apply via `document.documentElement.style.setProperty(...)`.
 */
export function themeColorsToCssVars(t: ThemeColors): Readonly<Record<string, string>> {
  return {
    [CSS_VAR_NAMES.bgStart]: t.background.start,
    [CSS_VAR_NAMES.bgEnd]: t.background.end,
    [CSS_VAR_NAMES.frameLight]: t.frame.light,
    [CSS_VAR_NAMES.frameMid]: t.frame.mid,
    [CSS_VAR_NAMES.frameDark]: t.frame.dark,
    [CSS_VAR_NAMES.surfaceLight]: t.surface.light,
    [CSS_VAR_NAMES.surfaceDark]: t.surface.dark,
    [CSS_VAR_NAMES.pointLightTop]: t.point.lightTop,
    [CSS_VAR_NAMES.pointLightBottom]: t.point.lightBottom,
    [CSS_VAR_NAMES.pointDarkTop]: t.point.darkTop,
    [CSS_VAR_NAMES.pointDarkBottom]: t.point.darkBottom,
    [CSS_VAR_NAMES.pointLabel]: t.point.numberLabel,
    [CSS_VAR_NAMES.barStart]: t.bar.start,
    [CSS_VAR_NAMES.barMid]: t.bar.mid,
    [CSS_VAR_NAMES.barEnd]: t.bar.end,
    [CSS_VAR_NAMES.checkerWhiteHighlight]: t.checker.white.highlight,
    [CSS_VAR_NAMES.checkerWhiteMid]: t.checker.white.mid,
    [CSS_VAR_NAMES.checkerWhiteShadow]: t.checker.white.shadow,
    [CSS_VAR_NAMES.checkerWhiteRim]: t.checker.white.rim,
    [CSS_VAR_NAMES.checkerWhiteLabel]: t.checker.white.label,
    [CSS_VAR_NAMES.checkerBlackHighlight]: t.checker.black.highlight,
    [CSS_VAR_NAMES.checkerBlackMid]: t.checker.black.mid,
    [CSS_VAR_NAMES.checkerBlackShadow]: t.checker.black.shadow,
    [CSS_VAR_NAMES.checkerBlackRim]: t.checker.black.rim,
    [CSS_VAR_NAMES.checkerBlackLabel]: t.checker.black.label,
    [CSS_VAR_NAMES.offTrayStart]: t.offTray.start,
    [CSS_VAR_NAMES.offTrayEnd]: t.offTray.end,
    [CSS_VAR_NAMES.offTrayInner]: t.offTray.inner,
    [CSS_VAR_NAMES.accentSelection]: t.accent.selection,
    [CSS_VAR_NAMES.accentLegalTarget]: t.accent.legalTarget,
    [CSS_VAR_NAMES.accentTurnGlowHuman]: t.accent.turnGlowHuman,
    [CSS_VAR_NAMES.accentTurnGlowAi]: t.accent.turnGlowAi,
    [CSS_VAR_NAMES.dialogBgStart]: t.dialog.bgStart,
    [CSS_VAR_NAMES.dialogBgEnd]: t.dialog.bgEnd,
    [CSS_VAR_NAMES.dialogText]: t.dialog.text,
    [CSS_VAR_NAMES.diceWhiteStart]: t.dice.white.start,
    [CSS_VAR_NAMES.diceWhiteEnd]: t.dice.white.end,
    [CSS_VAR_NAMES.diceWhitePip]: t.dice.white.pip,
    [CSS_VAR_NAMES.diceWhiteBorder]: t.dice.white.border,
    [CSS_VAR_NAMES.diceBlackStart]: t.dice.black.start,
    [CSS_VAR_NAMES.diceBlackEnd]: t.dice.black.end,
    [CSS_VAR_NAMES.diceBlackPip]: t.dice.black.pip,
    [CSS_VAR_NAMES.diceBlackBorder]: t.dice.black.border,
  };
}

/** Shorthand for the JSX `var(...)` reference. */
export function cssVar(name: keyof typeof CSS_VAR_NAMES): string {
  return `var(${CSS_VAR_NAMES[name]})`;
}
