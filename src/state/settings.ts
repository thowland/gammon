/**
 * User settings — Sprint 8.
 *
 * Captures the toggleable preferences exposed by the Sprint 8 settings
 * panel (PRD §3.6). Persisted as part of the `GameState` so a single
 * `localStorage` blob round-trips both gameplay and preferences.
 *
 * Phase 1 placeholders (per CLAUDE.md invariant 7):
 *   - `soundEnabled` — the toggle exists but no audio is wired in
 *     Phase 1; Phase 2 connects it to actual sound playback.
 *   - `theme` — only the literal `'traditional'` is supported in
 *     Phase 1. Sprint 9 paints it; Phase 3 extends.
 *
 * Architectural invariants (CLAUDE.md):
 *   - Pure module: no DOM, no React, no `localStorage`, no `window`.
 */

/**
 * Theme identifier. ADR-0023 widens the literal beyond Phase 1's
 * single value. Add new ids here when registering new themes (see
 * `src/themes/index.ts` for the full workflow).
 */
export type Theme = 'traditional' | 'high-contrast' | 'modern' | 'dark';

/** All theme ids — handy for the settings dropdown and tests. */
export const ALL_THEME_IDS: ReadonlyArray<Theme> = [
  'traditional',
  'high-contrast',
  'modern',
  'dark',
];

/** User settings — toggles from the Sprint 8 settings panel. */
export interface Settings {
  /** True iff the pip count is shown above the board. */
  readonly pipCountVisible: boolean;
  /** True iff the move log side panel is shown. */
  readonly moveLogVisible: boolean;
  /** True iff sound effects are enabled. Wired in ADR-0022; mute is the default. */
  readonly soundEnabled: boolean;
  /**
   * True iff the doubling cube is in play. Off by default so novice
   * players don't have to deal with cube decisions; toggle on in the
   * settings panel. See ADR-0020.
   */
  readonly cubeEnabled: boolean;
  /**
   * True iff "speed-play" tap-to-move input is active. When on, tapping
   * a source position commits a single-die move using the left
   * (next-to-be-used) die; tapping the dice swaps which die is next.
   * On by default. See ADR-0026.
   */
  readonly speedPlayEnabled: boolean;
  /** Theme — Phase 1 supports only 'traditional'. */
  readonly theme: Theme;
}

/** Default settings (used on first run and after a fresh-match reset). */
export function defaultSettings(): Settings {
  return {
    pipCountVisible: true,
    moveLogVisible: true,
    soundEnabled: false,
    cubeEnabled: false,
    speedPlayEnabled: true,
    theme: 'traditional',
  };
}

/**
 * Lightweight runtime check for a deserialised `Settings` blob. Used
 * by `state/persistence.ts` to validate loaded saves.
 */
export function isSettings(v: unknown): v is Settings {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  if (typeof o.pipCountVisible !== 'boolean') return false;
  if (typeof o.moveLogVisible !== 'boolean') return false;
  if (typeof o.soundEnabled !== 'boolean') return false;
  if (typeof o.cubeEnabled !== 'boolean') return false;
  if (typeof o.speedPlayEnabled !== 'boolean') return false;
  if (
    o.theme !== 'traditional' &&
    o.theme !== 'high-contrast' &&
    o.theme !== 'modern' &&
    o.theme !== 'dark'
  ) {
    return false;
  }
  return true;
}
