import { useEffect, useRef, type ReactElement } from 'react';
import { useFocusTrap } from './useFocusTrap';

export interface RulesHelpProps {
  /** True iff the modal is visible. */
  readonly open: boolean;
  /** Closes the modal. */
  readonly onClose: () => void;
}

/**
 * Rules help modal — Sprint 8 (PRD §3.6).
 *
 * Static reference covering basic backgammon rules. Phase 2's
 * doubling cube rules are intentionally omitted (CLAUDE.md
 * invariant 7). Markdown-style content rendered as semantic JSX —
 * no markdown library needed for the small Phase 1 surface.
 */
export function RulesHelp({ open, onClose }: RulesHelpProps): ReactElement | null {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Sprint 10: trap focus inside the dialog while it's open.
  useFocusTrap(dialogRef, open);

  if (!open) return null;
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events,jsx-a11y/no-static-element-interactions -- backdrop dismissal is supplementary; keyboard users dismiss via Escape (handled in useEffect above) or the Close button.
    <div
      className="rules-help-backdrop"
      data-testid="rules-help-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="rules-help"
        role="dialog"
        aria-label="Rules help"
        aria-modal="true"
        data-testid="rules-help"
      >
        <div className="rules-help-header">
          <h2>Backgammon rules</h2>
          <button
            type="button"
            onClick={onClose}
            data-testid="rules-help-close-button"
            aria-label="Close help"
          >
            Close
          </button>
        </div>

        <section>
          <h3>Starting position</h3>
          <p>
            Each side starts with 15 checkers laid out in the standard position: two checkers on the
            24-point, five on the 13-point, three on the 8-point, and five on the 6-point. Black
            mirrors the layout across the centre.
          </p>
        </section>

        <section>
          <h3>Movement</h3>
          <p>
            On each turn a player rolls two dice and moves checkers in the direction of their home
            board. The two dice can move two different checkers or twice the same checker (using
            each die in turn). Doubles play four times the rolled value.
          </p>
          <p>
            A checker may not land on a point occupied by two or more opposing checkers. If only one
            die can be played, it must be; if both dice are individually playable but no sequence
            uses both, the higher die must be played.
          </p>
        </section>

        <section>
          <h3>Hitting and the bar</h3>
          <p>
            Landing on a point with a single opposing checker (a <em>blot</em>) sends that checker
            to the <em>bar</em>. A player with checkers on the bar must re-enter all of them in the
            opponent&rsquo;s home board before making any other move. A die that cannot enter is
            forfeit. If every home-board point is blocked, the entire turn is forfeit (a{' '}
            <em>dance</em>).
          </p>
        </section>

        <section>
          <h3>Bearing off</h3>
          <p>
            Once all 15 of a side&rsquo;s checkers are in their home board, that side may begin
            bearing off. A die exactly matching a point&rsquo;s distance to off bears that checker
            off. A die higher than the highest occupied home-board point bears off the highest
            occupied checker (the <em>overshoot</em> rule).
          </p>
        </section>

        <section>
          <h3>Winning</h3>
          <ul>
            <li>
              <strong>Normal win (1 point):</strong> the loser has borne off at least one checker.
            </li>
            <li>
              <strong>Gammon (2 points):</strong> the loser has not borne off any checker, and has
              no checker in the winner&rsquo;s home board or on the bar.
            </li>
            <li>
              <strong>Backgammon (3 points):</strong> the loser has not borne off any checker, and
              has at least one checker on the bar or in the winner&rsquo;s home board.
            </li>
          </ul>
        </section>

        <section>
          <h3>Match play</h3>
          <p>
            A match is a sequence of games played to a target score. Whichever side first reaches
            the target wins the match.
          </p>
        </section>
      </div>
    </div>
  );
}
