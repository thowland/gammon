import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { Board } from './ui/Board';
import { GameOverPanel } from './ui/GameOverPanel';
import { GameContext, GameProvider, useGameDispatch, useGameState } from './ui/GameProvider';
import { HamburgerMenu } from './ui/HamburgerMenu';
import { MoveLogDialog } from './ui/MoveLogDialog';
import { AboutDialog } from './ui/AboutDialog';
import { PipCount } from './ui/PipCount';
import { PrimaryActions } from './ui/PrimaryActions';
import { DoubleOfferDialog } from './ui/DoubleOfferDialog';
import { ResignDialog } from './ui/ResignDialog';
import { useSoundEffects } from './ui/useSoundEffects';
import { useThemeEffect } from './ui/useThemeEffect';
import { RotateHint } from './ui/RotateHint';
import { RulesHelp } from './ui/RulesHelp';
import { Scoreboard } from './ui/Scoreboard';
import { SettingsPanel } from './ui/SettingsPanel';
import { StatusMessage, type StatusKind } from './ui/StatusMessage';
import { TurnIndicator } from './ui/TurnIndicator';
import { canExtendTurn, type GameAction, type GameState } from './state/game';

/**
 * Root composition.
 *
 * ADR-0016 layout refactor: the right column has been removed in favour
 * of a single header strip + a full-width board. The header carries
 * (left to right) the Roll/Done buttons, the turn indicator, the match
 * scoreboard, the pip count, an inline status-message area, and the
 * hamburger menu. The move log moved into a modal opened from the
 * hamburger menu.
 */
export function App(): ReactElement {
  return (
    <GameProvider>
      <AppShell />
    </GameProvider>
  );
}

interface StatusMessageState {
  readonly text: string;
  readonly kind: StatusKind;
}

function AppShell(): ReactElement {
  const state = useGameState();
  const baseDispatch = useGameDispatch();
  const [showMoves, setShowMoves] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [resignOpen, setResignOpen] = useState(false);
  const [moveLogOpen, setMoveLogOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<StatusMessageState | null>(null);

  // Wrap dispatch so we can:
  //   - tag MoveChecker attempts and verify in a follow-up effect
  //     whether the board actually changed (it didn't ⇒ illegal);
  //   - clear the status message on any action the user explicitly
  //     takes that progresses the game.
  // ADR-0016.
  const stateRef = useRef<GameState>(state);
  stateRef.current = state;
  const pendingAttemptRef = useRef<{ readonly board: GameState['board'] } | null>(null);
  // `attemptTick` forces the detector effect to re-run even when the
  // reducer returns the same state reference (the path most illegal
  // MoveChecker dispatches take). Without this, useReducer skips the
  // re-render, the effect never fires, and the attempt is silently
  // dropped on the floor.
  const [attemptTick, setAttemptTick] = useState(0);
  // Monotonic counter that ticks every time the wrapped dispatcher
  // detects an illegal MoveChecker attempt. `useSoundEffects` keys off
  // changes to this counter to fire the `illegal-move` clip. Distinct
  // from `attemptTick` (which fires on every attempt) — we only want
  // the illegal-move sound on actually-illegal attempts.
  const [illegalAttemptTick, setIllegalAttemptTick] = useState(0);

  const dispatch = useCallback(
    (action: GameAction): void => {
      // Anything that progresses the game clears any prior status.
      // Per the chosen behaviour ("persist until next state change"),
      // these are the user-visible state changes worth resetting on.
      if (
        action.type === 'RollDice' ||
        action.type === 'EndTurn' ||
        action.type === 'UndoMove' ||
        action.type === 'ResetTurn' ||
        action.type === 'NewGame' ||
        action.type === 'NewMatch' ||
        action.type === 'Resign'
      ) {
        setStatusMessage(null);
      }
      if (action.type === 'MoveChecker') {
        pendingAttemptRef.current = { board: stateRef.current.board };
        setAttemptTick((n) => n + 1);
      }
      baseDispatch(action);
    },
    [baseDispatch]
  );

  // Re-provide the GameContext so all downstream consumers (Board,
  // PrimaryActions, HamburgerMenu, etc.) pick up the wrapped dispatch.
  const ctxValue = useMemo(() => ({ state, dispatch }), [state, dispatch]);

  // Watch state transitions for status-worthy events. Each branch
  // detects exactly one transition; the message persists until the
  // user takes a progressive action (handled in `dispatch`) or another
  // detected transition replaces it.
  const prevRef = useRef({
    board: state.board,
    lastTurnDanced: state.lastTurnDanced,
    dice: state.dice,
    diceRemaining: state.diceRemaining,
    sideToMove: state.sideToMove,
    humanSide: state.humanSide,
  });
  useEffect(() => {
    const prev = prevRef.current;

    // Illegal move attempt: the user dispatched MoveChecker but the
    // reducer didn't change the board (and the game isn't over).
    if (pendingAttemptRef.current && pendingAttemptRef.current.board === state.board) {
      if (state.gameResult === null) {
        setStatusMessage({ text: "That move isn't legal.", kind: 'warn' });
        setIllegalAttemptTick((n) => n + 1);
      }
    }
    pendingAttemptRef.current = null;

    // 2026-06-07: human rolled into a dance — dice just appeared but
    // no legal play exists. Surface the hint immediately so the
    // player knows to tap the dice to pass.
    if (
      prev.dice === null &&
      state.dice !== null &&
      state.sideToMove === state.humanSide &&
      state.diceRemaining.length > 0 &&
      !canExtendTurn(state)
    ) {
      setStatusMessage({
        text: 'No legal moves with this roll — tap the dice to pass the turn.',
        kind: 'warn',
      });
    } else if (state.lastTurnDanced !== null && state.lastTurnDanced !== prev.lastTurnDanced) {
      // Dance confirmed: lastTurnDanced just flipped to a side (the
      // dancing side's EndTurn fired, either by tap or AI auto-pass).
      const who = state.lastTurnDanced === state.humanSide ? 'You' : 'Computer';
      setStatusMessage({
        text: `${who} danced — no legal moves with this roll.`,
        kind: 'warn',
      });
    } else if (
      // Couldn't use all dice on EndTurn: previous turn had dice with
      // remaining values, current state has cleared dice (turn ended)
      // and it wasn't a dance.
      prev.dice !== null &&
      state.dice === null &&
      prev.diceRemaining.length > 0 &&
      state.lastTurnDanced === null &&
      prev.lastTurnDanced === state.lastTurnDanced
    ) {
      const who = prev.sideToMove === prev.humanSide ? 'You' : 'Computer';
      const left = prev.diceRemaining.length;
      const dieWord = left === 1 ? 'die' : 'dice';
      setStatusMessage({
        text: `${who} couldn't use ${left === 1 ? 'a' : `${left}`} ${dieWord}.`,
        kind: 'info',
      });
    }

    prevRef.current = {
      board: state.board,
      lastTurnDanced: state.lastTurnDanced,
      dice: state.dice,
      diceRemaining: state.diceRemaining,
      sideToMove: state.sideToMove,
      humanSide: state.humanSide,
    };
  }, [state, attemptTick]);

  const toggleShowMoves = useCallback(() => setShowMoves((v) => !v), []);
  const openSettings = useCallback(() => setSettingsOpen(true), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const openHelp = useCallback(() => setHelpOpen(true), []);
  const closeHelp = useCallback(() => setHelpOpen(false), []);
  const openMoveLog = useCallback(() => setMoveLogOpen(true), []);
  const closeMoveLog = useCallback(() => setMoveLogOpen(false), []);
  const openAbout = useCallback(() => setAboutOpen(true), []);
  const closeAbout = useCallback(() => setAboutOpen(false), []);
  const openResign = useCallback(() => setResignOpen(true), []);
  const closeResign = useCallback(() => setResignOpen(false), []);

  const confirmResign = useCallback(() => {
    dispatch({ type: 'Resign' });
    setResignOpen(false);
  }, [dispatch]);

  // Apply the active theme's CSS variables to documentElement.
  // ADR-0023: a useLayoutEffect inside the hook keeps the variable
  // updates synchronous-after-commit so the user never sees a frame
  // in the wrong theme on first paint.
  useThemeEffect(state.settings.theme);

  // Wire sound effects. The hook owns the AudioEngine instance and
  // plays sounds on state transitions; `state.settings.soundEnabled`
  // drives mute. The illegal-attempt counter feeds the `illegal-move`
  // clip via a separate signal (the reducer can't differentiate a
  // rejected MoveChecker from a stable state).
  useSoundEffects(state, illegalAttemptTick);

  // Auto-hide Show Moves when the player commits a move (the
  // turn-snapshots length drops back to ≤ 1 after EndTurn / dance
  // / new-game) or when the dice clear (dice == null indicates an
  // ended turn).
  useEffect(() => {
    if (state.dice === null && showMoves) {
      setShowMoves(false);
    }
  }, [state.dice, showMoves]);

  return (
    <GameContext.Provider value={ctxValue}>
      <main className="app">
        <div className="gammon-stage">
          <div className="gammon-stage-inner">
            <header className="gammon-header" data-testid="gammon-header">
              <div className="gammon-header-actions">
                <PrimaryActions />
              </div>
              <div className="gammon-header-status">
                <TurnIndicator />
                <Scoreboard />
                <PipCount />
              </div>
              <div className="gammon-header-message">
                <StatusMessage
                  text={statusMessage?.text ?? null}
                  kind={statusMessage?.kind ?? 'info'}
                />
              </div>
              <div className="gammon-header-menu">
                <HamburgerMenu
                  showMoves={showMoves}
                  onToggleShowMoves={toggleShowMoves}
                  onOpenSettings={openSettings}
                  onOpenHelp={openHelp}
                  onOpenMoveLog={openMoveLog}
                  onOpenAbout={openAbout}
                  onResign={openResign}
                />
              </div>
            </header>
            <div className="gammon-board-area">
              <Board showMoves={showMoves} />
            </div>
          </div>
        </div>
        <GameOverPanel />
        <SettingsPanel open={settingsOpen} onClose={closeSettings} />
        <RulesHelp open={helpOpen} onClose={closeHelp} />
        <MoveLogDialog open={moveLogOpen} onClose={closeMoveLog} />
        <AboutDialog open={aboutOpen} onClose={closeAbout} />
        <ResignDialog open={resignOpen} onConfirm={confirmResign} onCancel={closeResign} />
        <DoubleOfferDialog />
        <RotateHint />
      </main>
    </GameContext.Provider>
  );
}
