/**
 * useThemeEffect integration tests (ADR-0023).
 *
 * The hook applies the active theme's CSS variables to
 * `<html>` (`documentElement`). We can't easily assert "the SVG
 * gradient is now pure white" in jsdom (CSS variables don't resolve
 * through computed-style reliably), but we CAN assert that the
 * variables are set on the element and that they change when the
 * theme prop changes.
 */

import { describe, expect, it } from 'vitest';
import { act, render } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { useThemeEffect } from '../../src/ui/useThemeEffect';
import type { Theme } from '../../src/state/settings';
import { CSS_VAR_NAMES, THEMES } from '../../src/themes';

function Harness({
  initial,
  registerSetter,
}: {
  readonly initial: Theme;
  readonly registerSetter: (set: (t: Theme) => void) => void;
}): ReactElement {
  const [theme, setTheme] = useState<Theme>(initial);
  registerSetter(setTheme);
  useThemeEffect(theme);
  return <></>;
}

function renderHarness(initial: Theme): { setTheme: (t: Theme) => void } {
  let setterRef: (t: Theme) => void = () => {};
  render(
    <Harness
      initial={initial}
      registerSetter={(s) => {
        setterRef = s;
      }}
    />
  );
  return { setTheme: (t: Theme) => act(() => setterRef(t)) };
}

describe('useThemeEffect', () => {
  it('sets data-theme on documentElement', () => {
    renderHarness('traditional');
    expect(document.documentElement.getAttribute('data-theme')).toBe('traditional');
  });

  it('updates data-theme when the prop changes', () => {
    const { setTheme } = renderHarness('traditional');
    setTheme('high-contrast');
    expect(document.documentElement.getAttribute('data-theme')).toBe('high-contrast');
  });

  it('applies all CSS variables as inline overrides', () => {
    renderHarness('high-contrast');
    const palette = THEMES['high-contrast'];
    // Spot-check a handful — every variable is exercised by the
    // themeRegistry test; here we just confirm the hook actually
    // wrote them to the inline style.
    expect(document.documentElement.style.getPropertyValue(CSS_VAR_NAMES.accentSelection)).toBe(
      palette.accent.selection
    );
    expect(
      document.documentElement.style.getPropertyValue(CSS_VAR_NAMES.checkerWhiteHighlight)
    ).toBe(palette.checker.white.highlight);
  });

  it('clears the previous theme overrides on theme change', () => {
    const { setTheme } = renderHarness('high-contrast');
    const hcSelection = THEMES['high-contrast'].accent.selection;
    expect(document.documentElement.style.getPropertyValue(CSS_VAR_NAMES.accentSelection)).toBe(
      hcSelection
    );
    setTheme('modern');
    const modernSelection = THEMES['modern'].accent.selection;
    expect(document.documentElement.style.getPropertyValue(CSS_VAR_NAMES.accentSelection)).toBe(
      modernSelection
    );
    expect(modernSelection).not.toBe(hcSelection);
  });
});
