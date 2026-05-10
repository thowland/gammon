/**
 * AI move-preview context — ADR-0013.
 *
 * When the computer opponent is about to play a move, the UI flashes a
 * cue on the source point ~150 ms before the slide, and holds a cue on
 * the destination point ~200 ms after the slide. The cue lives here as
 * **ephemeral local React state** rather than in the persisted reducer:
 *
 *   - It has no behavioural meaning; it's purely a viewer aid.
 *   - It would be wasted bytes in the localStorage blob.
 *   - It would force a schema bump (currently v6) for an animation
 *     fragment whose lifetime is < 1 second.
 *
 * The provider that owns the state is `GameProvider` (it owns the AI
 * turn driver, which is what drives the cue). Consumers read the
 * preview via `useAIPreview()`.
 *
 * The `AIPreview` shape:
 *   - `kind: 'source'` — the AI is about to move FROM `position`. The
 *     `from`/`to` fields are both informational; consumers only need
 *     `position` + `kind` to render.
 *   - `kind: 'destination'` — the AI just moved TO `position`. Same.
 *
 * The `position` field is the `Position` value (point index / 'bar' /
 * 'off') that should currently render the cue.
 */

import { createContext, useContext } from 'react';
import type { Position } from '../rules/board';

export interface AIPreview {
  readonly kind: 'source' | 'destination';
  /** The current position to highlight. */
  readonly position: Position;
  /** Source position of the move (informational; same as `position` when kind === 'source'). */
  readonly from: Position;
  /** Destination position of the move (informational; same as `position` when kind === 'destination'). */
  readonly to: Position;
}

export const AIPreviewContext = createContext<AIPreview | null>(null);

/**
 * Read the current AI preview, or `null` if none is active.
 *
 * Used by `Point.tsx` to render the source-flash / destination-hold
 * highlight when the point's index matches.
 */
export function useAIPreview(): AIPreview | null {
  return useContext(AIPreviewContext);
}
