import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { Board } from './ui/Board';
import { Controls } from './ui/Controls';
import { GameOverPanel } from './ui/GameOverPanel';
import { GameProvider, useGameDispatch, useGameState } from './ui/GameProvider';
import { MoveLog } from './ui/MoveLog';
import { PipCount } from './ui/PipCount';
import { ResignDialog } from './ui/ResignDialog';
import { RulesHelp } from './ui/RulesHelp';
import { Scoreboard } from './ui/Scoreboard';
import { SettingsPanel } from './ui/SettingsPanel';

/**
 * Root composition.
 *
 * Sprint 8 introduces a handful of overlay UIs (settings, help,
 * resign confirmation, move-log side panel) that need ephemeral
 * open/closed state. These are tracked in App-local React state
 * rather than the persistent `GameState` because their visibility
 * is purely a UI concern (closing a dialog should not be persisted
 * across reloads).
 *
 * Show Moves is also App-local so the parent can flip it off
 * automatically the next time the human commits a move (the
 * `useEffect` watcher below — covered by tests).
 */
export function App(): ReactElement {
  return (
    <GameProvider>
      <AppShell />
    </GameProvider>
  );
}

function AppShell(): ReactElement {
  const state = useGameState();
  const dispatch = useGameDispatch();
  const [showMoves, setShowMoves] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [resignOpen, setResignOpen] = useState(false);

  const toggleShowMoves = useCallback(() => setShowMoves((v) => !v), []);
  const openSettings = useCallback(() => setSettingsOpen(true), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const openHelp = useCallback(() => setHelpOpen(true), []);
  const closeHelp = useCallback(() => setHelpOpen(false), []);
  const openResign = useCallback(() => setResignOpen(true), []);
  const closeResign = useCallback(() => setResignOpen(false), []);

  const confirmResign = useCallback(() => {
    dispatch({ type: 'Resign' });
    setResignOpen(false);
  }, [dispatch]);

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
    <main className="app">
      {/*
        Sprint 9 layout: a single fixed-aspect "stage" that fills the
        viewport and gracefully letterboxes on portrait. Inside the
        stage, a 2-column grid puts the SVG board on the left (taking
        ~3/4 of the width) and the side panel (scoreboard, pip count,
        move log, controls) on the right. PRD §3.8.
      */}
      <div className="gammon-stage">
        <div className="gammon-stage-inner">
          <h1 className="gammon-heading">Gammon</h1>
          <div className="gammon-board-area">
            <Board showMoves={showMoves} />
          </div>
          <div className="gammon-side">
            <div className="gammon-sidetop">
              <Scoreboard />
              <PipCount />
            </div>
            <div className="gammon-sidemid">
              <MoveLog />
            </div>
            <div className="gammon-sidebot">
              <Controls
                showMoves={showMoves}
                onToggleShowMoves={toggleShowMoves}
                onOpenSettings={openSettings}
                onOpenHelp={openHelp}
                onResign={openResign}
              />
            </div>
          </div>
        </div>
      </div>
      <GameOverPanel />
      <SettingsPanel open={settingsOpen} onClose={closeSettings} />
      <RulesHelp open={helpOpen} onClose={closeHelp} />
      <ResignDialog open={resignOpen} onConfirm={confirmResign} onCancel={closeResign} />
    </main>
  );
}
