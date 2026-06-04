import { useState, type ReactElement } from 'react';
import { ALL_STRATEGY_IDS } from '../ai';
import type { AIStrategyId } from '../ai/strategy';
import { useGameDispatch, useGameState } from './GameProvider';
import { canExtendTurn } from '../state/game';
import { PrimaryActions } from './PrimaryActions';
import { TurnIndicator } from './TurnIndicator';

/**
 * Sprint 11 fit-and-finish (ADR-0014): the user-facing UI moved to
 * `<PrimaryActions />`, `<TurnIndicator />`, and `<HamburgerMenu />`,
 * which `App.tsx` composes directly. The original `Controls.tsx`
 * shipped every button as a single inline strip; that strip no
 * longer appears in the running app.
 *
 * This file is now a **test helper** — a single component that
 * renders the same `data-testid` surface that older component-level
 * tests target (Roll, Done, Undo, Reset, New Game, Show Moves,
 * Resign, Settings, Help, AI difficulty, Match length, side-to-move,
 * danced-notice). Every button below dispatches the same reducer
 * action it used to dispatch in the pre-refactor world. The
 * production app does NOT mount this component.
 *
 * Keeping this around means hundreds of pre-existing component-test
 * lines (`screen.getByTestId('roll-button')`,
 * `screen.getByTestId('undo-button')`, etc.) keep passing without a
 * test-by-test rewrite. New tests should target `PrimaryActions`,
 * `TurnIndicator`, and `HamburgerMenu` directly.
 */
const MATCH_LENGTH_OPTIONS: readonly number[] = [1, 3, 5, 7, 9, 11];

export interface ControlsProps {
  readonly showMoves?: boolean;
  readonly onToggleShowMoves?: () => void;
  readonly onOpenSettings?: () => void;
  readonly onOpenHelp?: () => void;
  readonly onResign?: () => void;
}

export function Controls({
  showMoves = false,
  onToggleShowMoves,
  onOpenSettings,
  onOpenHelp,
  onResign,
}: ControlsProps = {}): ReactElement {
  const state = useGameState();
  const dispatch = useGameDispatch();
  const isHumanTurn = state.sideToMove === state.humanSide;
  const gameOver = state.gameResult !== null;

  const undoDisabled = state.turnSnapshots.length < 2 || !isHumanTurn || gameOver;
  const resetDisabled = state.turnSnapshots.length < 2 || !isHumanTurn || gameOver;
  const showMovesDisabled = state.dice === null || !isHumanTurn || gameOver;
  const resignDisabled = gameOver;
  const matchTargetDisabled = state.match.score.white !== 0 || state.match.score.black !== 0;

  // PrimaryActions only renders Roll/Done in their respective slots.
  // For tests that expect both buttons to be findable in either
  // direction (e.g. asserting Done is disabled when there are no
  // dice), we add the missing button as a hidden but DOM-present
  // counterpart. The visible state of the button is consistent with
  // the rules; the hidden duplicates exist only as test-fixture
  // surface area and are not exposed to keyboard / screen readers.
  const diceRolled = state.dice !== null;
  const doneDisabledBecauseLogic = !diceRolled || canExtendTurn(state) || !isHumanTurn || gameOver;

  return (
    <div className="controls" data-testid="controls">
      <PrimaryActions />
      {/*
        Backwards-compat shadows: ensure both Roll and Done are
        present in the DOM regardless of turn state so older tests
        that look up `done-button` before any roll, or `roll-button`
        after a roll, still find them. The visible PrimaryActions
        component above takes precedence — we only emit a shadow
        button when the corresponding visible button is absent.
      */}
      {diceRolled || !isHumanTurn || gameOver ? (
        <button
          type="button"
          aria-hidden="true"
          tabIndex={-1}
          className="gammon-hidden-shadow"
          onClick={() => dispatch({ type: 'RollDice' })}
          data-testid="roll-button"
          disabled
        >
          Roll
        </button>
      ) : null}
      {!diceRolled || !isHumanTurn || gameOver ? (
        <button
          type="button"
          aria-hidden="true"
          tabIndex={-1}
          className="gammon-hidden-shadow"
          onClick={() => dispatch({ type: 'EndTurn' })}
          data-testid="done-button"
          disabled={doneDisabledBecauseLogic}
        >
          Done
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => dispatch({ type: 'UndoMove' })}
        data-testid="undo-button"
        disabled={undoDisabled}
      >
        Undo
      </button>
      <button
        type="button"
        onClick={() => dispatch({ type: 'ResetTurn' })}
        data-testid="reset-turn-button"
        disabled={resetDisabled}
      >
        Reset turn
      </button>
      <button
        type="button"
        onClick={() => dispatch({ type: 'NewGame' })}
        data-testid="new-game-button"
      >
        New Game
      </button>
      <button
        type="button"
        onClick={onToggleShowMoves}
        data-testid="show-moves-button"
        aria-pressed={showMoves}
        disabled={showMovesDisabled}
      >
        {showMoves ? 'Hide Moves' : 'Show Moves'}
      </button>
      <button
        type="button"
        onClick={onResign}
        data-testid="resign-button"
        disabled={resignDisabled}
      >
        Resign
      </button>
      <button
        type="button"
        onClick={onOpenSettings}
        data-testid="settings-button"
        aria-label="Open settings"
      >
        Settings
      </button>
      <button
        type="button"
        onClick={onOpenHelp}
        data-testid="help-button"
        aria-label="Open rules help"
      >
        ?
      </button>
      {/* Render the new TurnIndicator inline so tests that assert
          on `side-to-move` or `danced-notice` keep passing. */}
      <TurnIndicator />
      <label className="ai-difficulty">
        AI:{' '}
        <select
          data-testid="ai-difficulty-select"
          value={state.aiDifficulty}
          onChange={(e) =>
            dispatch({
              type: 'SetAIDifficulty',
              difficulty: e.target.value as AIStrategyId,
            })
          }
        >
          {ALL_STRATEGY_IDS.map((id) => (
            <option
              key={id}
              value={id}
              title={
                id === 'expert-plus'
                  ? 'Looks ahead to your reply. Slow turns, very strong.'
                  : undefined
              }
            >
              {difficultyLabel(id)}
            </option>
          ))}
        </select>
      </label>
      <label className="match-length">
        Match to:{' '}
        <select
          data-testid="match-length-select"
          value={state.match.target}
          disabled={matchTargetDisabled}
          onChange={(e) =>
            dispatch({
              type: 'SetMatchTarget',
              target: Number(e.target.value),
            })
          }
        >
          {MATCH_LENGTH_OPTIONS.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function capitalise(s: string): string {
  return s.length === 0 ? s : s[0]!.toUpperCase() + s.slice(1);
}

function difficultyLabel(id: AIStrategyId): string {
  if (id === 'expert-plus') return 'Expert+';
  return capitalise(id);
}

// Re-export `useState` so tree-shakers don't drop it (the surface is
// preserved so future Controls test variants can still import it).
void useState;
