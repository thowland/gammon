import { useEffect, useRef, type ReactElement } from 'react';
import { MoveLog } from './MoveLog';
import { useFocusTrap } from './useFocusTrap';

export interface MoveLogDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

/**
 * Modal wrapper for the move log — ADR-0016.
 *
 * The move log used to live in the right column. The full-width board
 * layout no longer affords a side panel, so the log is now opened on
 * demand from the hamburger menu. The inner `<MoveLog />` is reused
 * unchanged so the autoscroll / `settings.moveLogVisible` behaviour
 * carries over.
 */
export function MoveLogDialog({ open, onClose }: MoveLogDialogProps): ReactElement | null {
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
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events,jsx-a11y/no-static-element-interactions -- backdrop dismissal is supplementary; keyboard users dismiss via Escape (handled above) or the Close button.
    <div
      className="move-log-dialog-backdrop"
      data-testid="move-log-dialog-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="move-log-dialog"
        role="dialog"
        aria-label="Move log"
        aria-modal="true"
        data-testid="move-log-dialog"
      >
        <div className="move-log-dialog-header">
          <h2>Move log</h2>
          <button
            type="button"
            onClick={onClose}
            data-testid="move-log-dialog-close-button"
            aria-label="Close move log"
          >
            Close
          </button>
        </div>
        <div className="move-log-dialog-body">
          <MoveLog />
        </div>
      </div>
    </div>
  );
}
