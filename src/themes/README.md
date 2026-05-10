# `src/themes/` — visual themes

Plain-data colour palettes plus contrast-verification utilities. Phase 1 ships only the traditional wood-grain theme; Phase 2 will add a high-contrast sibling.

## Invariants

- **Pure data.** No DOM, no React. UI components import the colour values; SVG `<defs>` blocks reference the gradient ids by string.
- **One palette shape across themes.** Every theme exports a `ThemeColors` object matching the same interface so swapping themes is a one-import change.
- **Luminance contrast as the colourblind-safe property.** Adjacent meaningful colours differ in luminance, not just hue. ADR-0011 documents the palette choices; ADR-0012 documents the verification.

## Public API summary

| File             | Exports                                                                                                                                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `traditional.ts` | `ThemeColors` interface. `traditionalColors` palette. `GRADIENT_IDS`, `FILTER_IDS`. `animationDurations`. `fonts`.                                                                                          |
| `index.ts`       | Re-exports of `ThemeColors`, `GRADIENT_IDS`, `FILTER_IDS`, `animationDurations`, `fonts`. `getThemeColors(theme): ThemeColors`.                                                                             |
| `contrast.ts`    | `parseHex`, `relativeLuminance`, `contrastRatio`. `simulateColourblind(hex, type)`. `contrastUnderColourblind(a, b, type)`. `ColourblindType` (the `'deuteranopia'` / `'protanopia'` string literal union). |

## Files in this directory

- **`traditional.ts`** — the canonical palette: leather-felt background, wood-grain frame, ivory and walnut checkers, gold selection accent, sage legal-target highlight (chosen to be colourblind-distinct from the gold). Also exports `animationDurations` (checker slide, hit-to-bar, dice tumble, turn handoff) and the system-font stacks.
- **`index.ts`** — the registry. `getThemeColors(theme)` is the single entry point UI components call. To add a sibling theme: see `docs/extending.md`.
- **`contrast.ts`** — colour-contrast utilities used by `tests/unit/contrast.test.ts` to verify the palette. `contrastRatio` per WCAG 2.x, plus a Brettel-Viénot-Mollon-style colourblindness simulator (approximate — its principal use is asserting that no two adjacent meaningful colours collapse to the same luminance under simulation).

## Where to look next

- For "how do I add a new theme?" see `docs/extending.md`.
- For palette rationale and the no-animation-library decision, see `docs/decisions/0011-visual-polish-theme-and-animations.md`.
- For colourblind verification, see `docs/decisions/0012-accessibility-and-fairness.md`.
