import { useEffect, useRef, type ReactElement } from 'react';
import { useFocusTrap } from './useFocusTrap';

export interface ResignDialogProps {
  /** True iff the dialog is visible. */
  readonly open: boolean;
  /** User confirmed; dispatch `Resign`. */
  readonly onConfirm: () => void;
  /** User cancelled. */
  readonly onCancel: () => void;
}

/**
 * Resign confirmation dialog — Sprint 8 (PRD §3.5).
 *
 * Bound to the Resign button in `Controls.tsx`. The dialog explains
 * the consequence ("opponent will win this game") and offers
 * Confirm / Cancel buttons. Resigning treats the game as a normal
 * win for the AI side (1 point) — see `state/game.ts` `Resign`.
 */
export function ResignDialog({
  open,
  onConfirm,
  onCancel,
}: ResignDialogProps): ReactElement | null {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  // Sprint 10: trap focus inside the dialog while it's open.
  useFocusTrap(dialogRef, open);

  if (!open) return null;
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events,jsx-a11y/no-static-element-interactions -- backdrop dismissal is supplementary; keyboard users dismiss via Escape (handled in useEffect above) or the Cancel button.
    <div
      className="resign-dialog-backdrop"
      data-testid="resign-dialog-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        className="resign-dialog"
        role="dialog"
        aria-label="Confirm resign"
        aria-modal="true"
        data-testid="resign-dialog"
      >
        <p>Are you sure you want to resign? Your opponent will win this game.</p>
        <div className="resign-dialog-actions">
          <button type="button" data-testid="resign-confirm-button" onClick={onConfirm}>
            Resign
          </button>
          <button type="button" data-testid="resign-cancel-button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
