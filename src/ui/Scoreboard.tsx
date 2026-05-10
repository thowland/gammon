import type { ReactElement } from 'react';
import { useGameState } from './GameProvider';

/**
 * Sprint 7 match scoreboard.
 *
 * Renders the current match score and target. Intentionally minimal:
 * Sprint 8 polishes layout / typography / icons in the broader
 * supporting-UI pass. Tests assert via `data-testid` so future visual
 * tweaks don't break the test contract.
 *
 * Visible at all times (even before any game has finished) so the
 * player always knows what target they're playing to.
 */
export function Scoreboard(): ReactElement {
  const state = useGameState();
  const { score, target } = state.match;
  return (
    <div className="scoreboard" data-testid="scoreboard" data-target={String(target)}>
      <span className="scoreboard-target" data-testid="scoreboard-target">
        Match to {target}
      </span>
      <span
        className="scoreboard-white"
        data-testid="scoreboard-white"
        data-score={String(score.white)}
      >
        White: {score.white}
      </span>
      <span
        className="scoreboard-black"
        data-testid="scoreboard-black"
        data-score={String(score.black)}
      >
        Black: {score.black}
      </span>
    </div>
  );
}
