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
 * Theme identifier. The literal type pins us to a single Phase 1 value;
 * Phase 3 widens to `'traditional' | 'high-contrast' | ...`.
 */
export type Theme = 'traditional';

/** User settings — toggles from the Sprint 8 settings panel. */
export interface Settings {
  /** True iff the pip count is shown above the board. */
  readonly pipCountVisible: boolean;
  /** True iff the move log side panel is shown. */
  readonly moveLogVisible: boolean;
  /** True iff sound effects are enabled (Phase 2 will wire actual playback). */
  readonly soundEnabled: boolean;
  /**
   * True iff the doubling cube is in play. Off by default so novice
   * players don't have to deal with cube decisions; toggle on in the
   * settings panel. See ADR-0020.
   */
  readonly cubeEnabled: boolean;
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
  if (o.theme !== 'traditional') return false;
  return true;
}
