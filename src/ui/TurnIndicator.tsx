import type { ReactElement } from 'react';
import { useGameState } from './GameProvider';

/**
 * TurnIndicator — Sprint 11 fit-and-finish (ADR-0014).
 *
 * Dedicated section at the top of the right column. The first thing
 * the eye lands on when looking at the right column. Replaces the
 * old `<span className="side-to-move">` and `<span className="ai-thinking">`
 * inside `Controls.tsx`.
 *
 * Wording (per UXD spec §E.1, with the resolved open question to drop
 * the "AI thinking" sub-text):
 *   - human turn         → "Your turn"
 *   - AI turn (any phase) → "Computer's turn"
 *   - game over          → "Game over"
 *
 * When `state.lastTurnDanced !== null`, a small italicised line
 * announces the dance underneath the main label (the on-board AI
 * preview cue from ADR-0013 is the canonical "AI is moving"
 * feedback; we don't duplicate it here).
 *
 * Background tint is a subtle gradient cued by the active side. The
 * gradient values are derived from existing `accent.turnGlowHuman`,
 * `accent.turnGlowAi`, and `accent.selection` tokens — see the
 * `[data-turn=...]` rules in `styles.css`. AAA contrast is preserved
 * because the tint is < 15% alpha.
 *
 * Accessibility:
 *   - `aria-live="polite"` on the wrapper so screen readers announce
 *     turn flips.
 *   - The text content is the announcement (no extra `aria-label`).
 *   - Not focusable — informational text.
 */
export function TurnIndicator(): ReactElement {
  const state = useGameState();
  const isHumanTurn = state.sideToMove === state.humanSide;
  const gameOver = state.gameResult !== null;

  let dataTurn: 'human' | 'ai' | 'over';
  let label: string;
  let shortLabel: string;
  if (gameOver) {
    dataTurn = 'over';
    label = 'Game over';
    shortLabel = 'Over';
  } else if (isHumanTurn) {
    dataTurn = 'human';
    label = 'Your turn';
    shortLabel = 'You';
  } else {
    dataTurn = 'ai';
    label = "Computer's turn";
    shortLabel = 'CPU';
  }

  // Danced-notice — shown when the previous side just forfeited via a
  // closed-board dance. The notice's wording matches the original
  // `Controls.tsx` line so existing assertions pass.
  const danced = state.lastTurnDanced;

  return (
    <div
      className="gammon-turn-indicator"
      data-testid="turn-indicator"
      data-turn={dataTurn}
      aria-live="polite"
    >
      {/* Preserve `data-testid="side-to-move"` so existing component
          and e2e tests keep finding the live-region. The user-facing
          text is the new "Your turn" wording; the assertion-friendly
          attribute carries the raw side identifier. */}
      {/* Long + short labels — phone-landscape layout (height ≤ 500
          px) hides the long one and shows the short, ADR-0018. The
          test-id stays on the long label so existing assertions keep
          finding "Your turn" / "Computer's turn" / "Game over". */}
      <span
        className="gammon-turn-indicator-label gammon-turn-indicator-label-long"
        data-testid="side-to-move"
        data-side={state.sideToMove}
      >
        {label}
      </span>
      <span
        className="gammon-turn-indicator-label-short"
        data-testid="side-to-move-short"
        aria-hidden="true"
      >
        {shortLabel}
      </span>
      {danced ? (
        <span
          className="gammon-turn-indicator-danced"
          data-testid="danced-notice"
          data-danced-side={danced}
        >
          {danced === 'white' ? 'White' : 'Black'} danced — turn forfeit
        </span>
      ) : null}
    </div>
  );
}
