import { useEffect, useRef, type ReactElement } from 'react';
import { useFocusTrap } from './useFocusTrap';
import { APP_VERSION } from '../version';

export interface AboutDialogProps {
  /** True iff the dialog is visible. */
  readonly open: boolean;
  /** User dismissed the dialog. */
  readonly onClose: () => void;
}

/**
 * About — credits + version + brief description.
 *
 * Opened from the hamburger menu's "About" item (the last entry).
 * Pattern mirrors `ResignDialog`: a centred modal with the standard
 * Escape-to-close, click-backdrop-to-close, and focus-trap wiring.
 */
export function AboutDialog({ open, onClose }: AboutDialogProps): ReactElement | null {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useFocusTrap(dialogRef, open);

  if (!open) return null;
  const year = new Date().getFullYear();
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events,jsx-a11y/no-static-element-interactions -- backdrop dismissal is supplementary; keyboard users dismiss via Escape (handled in useEffect above) or the Close button.
    <div
      className="resign-dialog-backdrop"
      data-testid="about-dialog-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="resign-dialog about-dialog"
        role="dialog"
        aria-label="About Gammon"
        aria-modal="true"
        data-testid="about-dialog"
      >
        <h2 className="about-dialog-title">About Gammon</h2>
        <p className="about-dialog-description" data-testid="about-description">
          A web-based, single-player backgammon game. Play against four AI tiers (Beginner through
          Expert+), with a full doubling cube, match play, Crawford / post-Crawford handling, an
          accessible keyboard-first interface, and persistent local stats. Ships as a static
          progressive web app — no server, no account.
        </p>
        <dl className="about-dialog-credits" data-testid="about-credits">
          <dt>Created by</dt>
          <dd>Tim Howland</dd>
          <dt>Built with</dt>
          <dd>Anthropic Claude</dd>
          <dt>Version</dt>
          <dd data-testid="about-version">{APP_VERSION}</dd>
        </dl>
        <p className="about-dialog-copyright" data-testid="about-copyright">
          &copy; {year} Tim Howland
        </p>
        <p className="about-dialog-license" data-testid="about-license">
          Free software under the{' '}
          <a href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank" rel="noreferrer">
            GNU General Public License v3
          </a>{' '}
          or later. Comes with absolutely no warranty.
        </p>
        <div className="resign-dialog-actions">
          <button type="button" data-testid="about-close-button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
