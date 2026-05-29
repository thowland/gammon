import { useEffect, useRef, type ReactElement } from 'react';
import { useFocusTrap } from './useFocusTrap';

export interface ResetStatsDialogProps {
  /** True iff the dialog is visible. */
  readonly open: boolean;
  /** User confirmed; dispatch `ResetStats`. */
  readonly onConfirm: () => void;
  /** User cancelled. */
  readonly onCancel: () => void;
}

/**
 * Reset-stats confirmation dialog. Mirrors `ResignDialog` — stats
 * destruction is irreversible, so the SettingsPanel's "Reset Stats"
 * button routes through this confirmation before dispatching.
 */
export function ResetStatsDialog({
  open,
  onConfirm,
  onCancel,
}: ResetStatsDialogProps): ReactElement | null {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  useFocusTrap(dialogRef, open);

  if (!open) return null;
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events,jsx-a11y/no-static-element-interactions -- backdrop dismissal is supplementary; keyboard users dismiss via Escape (handled in useEffect above) or the Cancel button.
    <div
      className="reset-stats-dialog-backdrop"
      data-testid="reset-stats-dialog-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        className="reset-stats-dialog"
        role="dialog"
        aria-label="Confirm reset stats"
        aria-modal="true"
        data-testid="reset-stats-dialog"
      >
        <p>
          Reset all stats? This clears wins, games, and points across every difficulty. It cannot be
          undone.
        </p>
        <div className="reset-stats-dialog-actions">
          <button
            type="button"
            className="settings-panel-destructive-button"
            data-testid="reset-stats-confirm-button"
            onClick={onConfirm}
          >
            Reset Stats
          </button>
          <button type="button" data-testid="reset-stats-cancel-button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
