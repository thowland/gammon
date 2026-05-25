import type { ReactElement } from 'react';
import { canExtendTurn } from '../state/game';
import { canOfferDouble } from '../rules/match';
import { useGameDispatch, useGameState } from './GameProvider';

/**
 * PrimaryActions — Sprint 11 fit-and-finish (ADR-0014).
 *
 * The Roll and Done buttons. Used dozens of times per turn, so they
 * sit prominently in their own strip above the board (see
 * `docs/design/button-panel-refactor.md` §A and §B).
 *
 * Visibility / state rules (UXD §C.1, §C.2):
 *
 *   Roll:
 *     - rendered iff   isHumanTurn && !gameOver && !diceRolled
 *     - hidden once dice are rolled (the slot still keeps its layout
 *       anchor — Done sits in the same place).
 *
 *   Done:
 *     - rendered iff   diceRolled && isHumanTurn && !gameOver
 *     - disabled when canExtendTurn(state) is true (player still has
 *       a legal move available, so they must place the rest of their
 *       dice before ending the turn).
 *
 *   Both hidden on the AI's turn (no human action is appropriate).
 *
 * The `data-testid` attributes match the old `Controls.tsx` so
 * existing component and e2e tests find the buttons unchanged.
 */
export function PrimaryActions(): ReactElement {
  const state = useGameState();
  const dispatch = useGameDispatch();
  const isHumanTurn = state.sideToMove === state.humanSide;
  const gameOver = state.gameResult !== null;
  const diceRolled = state.dice !== null;

  // Roll: shown iff the human is on roll. After they roll, Done takes
  // over the slot. AI turns hide both (the AI driver does its own
  // dispatching).
  const showRoll = !diceRolled && isHumanTurn && !gameOver;
  const showDone = diceRolled && isHumanTurn && !gameOver;
  const doneDisabled = canExtendTurn(state);
  // ADR-0020: Double is offered at the start of the human's turn,
  // before rolling, and only when the cube is enabled and the human
  // owns (or shares) the cube.
  const showDouble =
    state.settings.cubeEnabled &&
    !diceRolled &&
    isHumanTurn &&
    !gameOver &&
    state.match.pendingOffer === null &&
    canOfferDouble(state.match, state.humanSide);

  return (
    <div className="gammon-primary-actions-row" data-testid="primary-actions">
      {showDouble ? (
        <button
          type="button"
          className="gammon-primary-button"
          onClick={() => dispatch({ type: 'OfferDouble' })}
          data-testid="double-button"
        >
          Double
        </button>
      ) : null}
      {showRoll ? (
        <button
          type="button"
          className="gammon-primary-button"
          onClick={() => dispatch({ type: 'RollDice' })}
          data-testid="roll-button"
        >
          Roll
        </button>
      ) : null}
      {showDone ? (
        <button
          type="button"
          className="gammon-primary-button"
          onClick={() => dispatch({ type: 'EndTurn' })}
          data-testid="done-button"
          disabled={doneDisabled}
        >
          Done
        </button>
      ) : null}
    </div>
  );
}
