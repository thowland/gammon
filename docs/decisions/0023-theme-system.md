# ADR-0023: Theme system — four palettes, CSS-variable-driven, JS as source of truth

- **Date:** 2026-05-29
- **Status:** Accepted
- **Phase:** 2 (Theme system) + 3 (additional themes)

## Context

The PRD called for a high-contrast theme in Phase 2 (PRD §3.9, §6
Phase 2) and reserved "additional themes" for Phase 3. The user
asked to land all of it together: keep the traditional "Classic"
look, add high-contrast for accessibility, plus a "Modern"
(blues + whites) and "Dark mode" palette — and build the system
so adding a fifth theme is a one-file addition.

Slice-1 of the theming work (ADR-0011, sweep 2026-05-26 follow-up)
already centralised the most-visible accent colours into a small
set of CSS variables. This ADR extends that approach to cover
**every** colour the board paints (38 variables), removes the
direct `traditionalColors` JSX imports, and adds a per-theme
runtime applicator so swapping is a `documentElement.style`
update — no React re-render of the board.

## Decisions

### 1. JS palettes are the source of truth; CSS variables are the conduit

Each theme lives as a `ThemeColors` object exported from its own
file (`src/themes/traditional.ts`, `highContrast.ts`, `modern.ts`,
`dark.ts`). `themes/cssVars.ts` exports a `themeColorsToCssVars()`
helper that maps the structured palette into a flat `Record<string,
string>` keyed by CSS custom-property names.

Why not just ship per-theme CSS blocks (`[data-theme="dark"] {
--gammon-... }`)? Two reasons:

- **Duplication.** Four themes × 38 variables = 152 lines per theme
  of variable assignments to keep in sync with the JS.
- **One source of truth.** When a theme adds a new colour key
  (e.g., a future `accent.cubeRing`), updating the JS palette
  silently propagates everywhere via the helper. CSS-only theming
  would need a hand-edit per theme.

The `:root` block in `styles.css` still contains the **traditional
defaults** as concrete values — they act as the fallback that
applies before React mounts (or if JS is disabled), so first paint
isn't unstyled.

### 2. `useThemeEffect` applies the active theme via `documentElement.style`

```ts
useThemeEffect(state.settings.theme);
```

The hook (in `src/ui/useThemeEffect.ts`) runs in a
**`useLayoutEffect`** so variables are set synchronously after
commit but before paint — no one-frame flash of the wrong theme on
initial render or on swap. It:

1. Reads the palette from the `THEMES` registry.
2. Calls `themeColorsToCssVars(palette)`.
3. Sets `data-theme` attribute and each `--gammon-*` variable on
   `document.documentElement`.

On theme change, the previous theme's overrides are **removed**
before the new ones are set. This matters if a future theme ships
a sparse palette that doesn't redefine every variable — without
the cleanup, it would inherit stale values from the previously
active theme.

### 3. SVG gradient stops read CSS variables directly

`BoardDefs.tsx` previously imported `traditionalColors` and passed
literal values into each `<stop stop-color="..." />`. After this
ADR, every stop reads `cssVar('frameLight')` etc. — SVG accepts
`var(...)` in `stop-color`, so swapping the variable instantly
updates the gradient. No React re-render of `BoardDefs` is needed
when the theme changes.

The same applies to per-checker rim / pip / label colours that
were being computed from `colors.checker.X` in component code:
they now read CSS variables, so they react to theme switches
without needing the theme as a prop.

### 4. Settings.theme widens to a four-value union

```ts
export type Theme = 'traditional' | 'high-contrast' | 'modern' | 'dark';
export const ALL_THEME_IDS: readonly Theme[] = [...];
```

The persistence shape gate in `state/settings.ts`'s `isSettings`
already accepts the four values; v6 saves with `theme: 'traditional'`
remain valid (the value is one of the accepted four) so **no
schema bump is needed**. The reducer's `SetSetting` branch widens
its theme-accept check to the same union.

The SettingsPanel's previous read-only `<span>Traditional</span>`
becomes a `<select>` listing the four themes, sourced from
`ALL_THEME_IDS` + `THEME_LABELS` so adding a fifth theme
automatically populates the dropdown.

### 5. Palette design notes

| Theme         | Identity                                                                                                                      |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Classic       | Warm walnut. Beige/walnut triangles, ivory/walnut checkers.                                                                   |
| High contrast | Pure black background, pure white + pure black checkers. Gold + cyan accents. AAA luminance contrast on every adjacent piece. |
| Modern        | Cool blues + whites. Navy background, silver frame, off-white + steel-blue triangles. Amber + teal accents.                   |
| Dark          | Soft system-dark. Charcoal frame, muted slate + dim playing field. Dim gold + sage accents.                                   |

Two themes share `#ffffff` as the white-checker highlight (high
contrast and modern); this is intentional (both want pure white
checkers) and the registry's distinctness test focuses on
`frame.light` instead — the colour most reliably distinct across
themes.

### 6. Adding a fifth theme (the workflow)

Documented at the top of `themes/index.ts` and ADR-0023 §6:

1. **Write the palette.** Create `src/themes/<id>.ts` exporting a
   `ThemeColors` object — copy any existing theme file and edit the
   values.
2. **Register it.** Add an entry to `THEMES` and `THEME_LABELS` in
   `themes/index.ts`.
3. **Widen the union.** Add the id string to the `Theme` type and
   `ALL_THEME_IDS` array in `src/state/settings.ts`.
4. **Update the persistence guard** in `state/settings.ts`'s
   `isSettings` and the reducer's `SetSetting` theme check.

No CSS, JSX, or test changes required for the board to render in
the new theme. The SettingsPanel dropdown picks it up
automatically.

The theme-registry tests pin the workflow: every id in
`ALL_THEME_IDS` must have a palette, a label, and complete CSS
variable coverage. Skipping any step fails CI.

## Consequences

- Four themes available end-to-end. The user can swap them from
  the Settings panel; the choice persists via the existing
  `Settings` storage.
- All JSX board components stop importing `traditionalColors`.
  The DiceTray colour-coding test had to be updated (it was
  asserting the hex value `'#1a1208'` for the white-pip fill;
  now the fill is `var(--gammon-dice-white-pip)`, and the value
  comes from `:root` / the active theme override).
- Persistence is unchanged. Pre-existing saves with
  `theme: 'traditional'` still load.
- Bundle size: each new theme adds ~80 lines of palette data
  (~3 KB minified each) — negligible vs the WAV sound assets.
- BoardDefs no longer depends on the theme module at runtime
  (only via CSS var references), so a future theme that needs
  to ship different SVG defs (not just colours) would require
  re-thinking that boundary. For now, every theme uses the same
  gradient stops just with different colour assignments.

## Alternatives considered

- **Per-theme CSS blocks (no JS theming).** Rejected — see §1.
  Maintaining four parallel CSS files is more error-prone than
  computing them from JS data.
- **CSS-in-JS at the component level.** Rejected — the
  CSS-variable approach decouples board paint from React render.
  A component-level CSS-in-JS solution would either re-render
  the whole board tree on theme swap or duplicate the same
  CSS-variable plumbing inside the library.
- **Prefers-color-scheme media query.** Considered for an
  auto-dark mode. Deferred — the user explicitly wants the
  choice to be an in-app setting (and dark mode is one option
  among four, not "the dark variant of one theme"). Could be
  added later as a `'system'` theme id that picks between
  `'dark'` and `'traditional'` at runtime.
- **Theme presets only for selection accents (not a full
  palette swap).** Considered as a smaller-scope alternative.
  Rejected — without a full palette the high-contrast theme
  can't actually deliver high contrast, and "modern" / "dark"
  identities lose most of their character.
