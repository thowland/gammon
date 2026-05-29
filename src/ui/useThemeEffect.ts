/**
 * `useThemeEffect` — apply the active theme's CSS variables to
 * `documentElement` and set the `data-theme` attribute (ADR-0023).
 *
 * Why a hook instead of CSS-only theming:
 *   - Per-theme CSS blocks in styles.css would duplicate the palette
 *     once per theme. With four themes (and counting) that's
 *     four × 38 = 152 lines of variable assignments to keep in sync.
 *     The JS palette objects are already the structured source of
 *     truth; this hook re-uses them.
 *   - `useLayoutEffect` fires synchronously after commit but before
 *     paint, so the user never sees a frame in the wrong theme on
 *     first render — same as if the CSS were applied from the start.
 *
 * Adding a new theme = "write a new palette file, register it in
 * `themes/index.ts`, widen the `Theme` union" — no edits to this
 * hook or to styles.css.
 */

import { useLayoutEffect } from 'react';
import type { Theme } from '../state/settings';
import { THEMES } from '../themes';
import { themeColorsToCssVars } from '../themes/cssVars';

/**
 * Apply `theme`'s CSS variables to `<html>` and set
 * `data-theme={theme}` so theme-scoped CSS rules (if any are ever
 * added) can target it.
 *
 * On `theme` change, the previous theme's overrides are cleared
 * before the new ones are set — otherwise a partial palette (one
 * that omits a variable defined by another theme) would inherit
 * stale values.
 */
export function useThemeEffect(theme: Theme): void {
  useLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const colors = THEMES[theme];
    if (!colors) return;
    const vars = themeColorsToCssVars(colors);

    root.setAttribute('data-theme', theme);
    for (const [name, value] of Object.entries(vars)) {
      root.style.setProperty(name, value);
    }

    return () => {
      // On cleanup (or theme change), remove the inline overrides so
      // the next theme starts from the stylesheet baseline. Without
      // this, a sparse future theme could inherit a previous theme's
      // value for a variable it doesn't itself set.
      for (const name of Object.keys(vars)) {
        root.style.removeProperty(name);
      }
    };
  }, [theme]);
}
