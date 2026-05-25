import { useEffect, useRef, type ReactElement } from 'react';
import { useGameDispatch, useGameState } from './GameProvider';
import { useFocusTrap } from './useFocusTrap';

/**
 * Take / Drop dialog — ADR-0020.
 *
 * Shown when the AI has offered the human a double. Slice 1 of the
 * cube work doesn't include AI offers (the AI auto-accepts but never
 * initiates), so the dialog is dormant in normal play; it lights up
 * once slice 2 adds AI cube competence.
 *
 * The dialog renders iff `state.match.pendingOffer.offeredBy` is the
 * AI side. When the human is the offerer, the AI side responds
 * automatically (see `GameProvider`'s AI driver) so no dialog appears.
 */
export function DoubleOfferDialog(): ReactElement | null {
  const state = useGameState();
  const dispatch = useGameDispatch();
  const dialogRef = useRef<HTMLDivElement>(null);

  const offer = state.match.pendingOffer;
  const aiSide = state.humanSide === 'white' ? 'black' : 'white';
  const open = offer !== null && offer.offeredBy === aiSide;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      // No Escape close — the player must Take or Drop.
      if (e.key === 'Escape') e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useFocusTrap(dialogRef, open);

  if (!open || offer === null) return null;

  return (
    <div className="resign-dialog-backdrop" data-testid="double-offer-backdrop">
      <div
        ref={dialogRef}
        className="resign-dialog"
        role="alertdialog"
        aria-label="Doubling cube — Take or Drop"
        aria-modal="true"
        data-testid="double-offer-dialog"
      >
        <p>
          Computer offers a double to <strong>{offer.proposedValue}</strong>. Take or drop?
        </p>
        <p className="settings-note">
          Take: play on at the new stake. Drop: forfeit this game for {state.match.cubeValue} point
          {state.match.cubeValue === 1 ? '' : 's'}.
        </p>
        <div className="resign-dialog-actions">
          <button
            type="button"
            data-testid="double-take-button"
            onClick={() => dispatch({ type: 'AcceptDouble' })}
          >
            Take
          </button>
          <button
            type="button"
            data-testid="double-drop-button"
            onClick={() => dispatch({ type: 'DropDouble' })}
          >
            Drop
          </button>
        </div>
      </div>
    </div>
  );
}
