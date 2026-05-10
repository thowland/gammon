import type { ReactElement } from 'react';
import { pipCounts } from '../rules/pipCount';
import { useGameState } from './GameProvider';

/**
 * Pip count display — Sprint 8 (PRD §3.6).
 *
 * Shows white's and black's pip counts side-by-side. The settings
 * panel can toggle visibility (`settings.pipCountVisible`); when
 * hidden, the component renders null so the layout collapses.
 *
 * Pip count is computed from the current board on every render. The
 * pure rules-engine helper (`rules/pipCount.ts`) is cheap — there is
 * no need for memoisation in the simple Phase 1 layout.
 */
export function PipCount(): ReactElement | null {
  const state = useGameState();
  if (!state.settings.pipCountVisible) return null;
  const counts = pipCounts(state.board);
  return (
    <div className="pip-count" data-testid="pip-count">
      <span
        className="pip-count-white"
        data-testid="pip-count-white"
        data-value={String(counts.white)}
      >
        White: {counts.white}
      </span>
      <span
        className="pip-count-black"
        data-testid="pip-count-black"
        data-value={String(counts.black)}
      >
        Black: {counts.black}
      </span>
    </div>
  );
}
