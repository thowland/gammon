/**
 * Theme registry — ADR-0023.
 *
 * Every shippable theme exports a `ThemeColors` palette; the
 * registry binds palette objects to the user-facing id stored in
 * `Settings.theme`. The `useThemeEffect` hook reads from
 * {@link THEMES} on every theme change and applies the resulting
 * CSS variables to `<html>`.
 *
 * **How to add a new theme:**
 *   1. Create `src/themes/<id>.ts` exporting a `ThemeColors`.
 *   2. Register it in {@link THEMES} below.
 *   3. Add the id to the `Theme` union in `src/state/settings.ts`.
 *   4. Add a human-readable label to {@link THEME_LABELS}.
 *
 * No CSS edits needed — `themes/cssVars.ts` is the conversion point.
 */

import type { Theme } from '../state/settings';
import { traditionalColors, type ThemeColors } from './traditional';
import { highContrastColors } from './highContrast';
import { modernColors } from './modern';
import { darkColors } from './dark';

export type { ThemeColors } from './traditional';
export { GRADIENT_IDS, FILTER_IDS, animationDurations, fonts } from './traditional';
export { themeColorsToCssVars, cssVar, CSS_VAR_NAMES, ALL_CSS_VAR_NAMES } from './cssVars';

/** All shippable themes, keyed by the `Settings.theme` id. */
export const THEMES: Readonly<Record<Theme, ThemeColors>> = {
  traditional: traditionalColors,
  'high-contrast': highContrastColors,
  modern: modernColors,
  dark: darkColors,
};

/** Human-readable labels for the settings dropdown. */
export const THEME_LABELS: Readonly<Record<Theme, string>> = {
  traditional: 'Classic',
  'high-contrast': 'High contrast',
  modern: 'Modern',
  dark: 'Dark',
};

/** Look up a theme's palette by `Settings.theme` value. */
export function getThemeColors(theme: Theme): ThemeColors {
  return THEMES[theme];
}
