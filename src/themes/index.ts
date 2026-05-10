/**
 * Theme registry — Sprint 9.
 *
 * Phase 1 ships only the traditional theme. Phase 2 will add a
 * `high-contrast` sibling: register it here, expose the same
 * `ThemeColors` shape, and the Settings panel's existing theme field
 * (`Settings.theme`, currently locked to `'traditional'`) becomes the
 * single switch.
 */

import type { Theme } from '../state/settings';
import { traditionalColors, type ThemeColors } from './traditional';

export type { ThemeColors } from './traditional';
export { GRADIENT_IDS, FILTER_IDS, animationDurations, fonts } from './traditional';

/** Look up a theme's palette by `Settings.theme` value. */
export function getThemeColors(theme: Theme): ThemeColors {
  switch (theme) {
    case 'traditional':
      return traditionalColors;
  }
}
