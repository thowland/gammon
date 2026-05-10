import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { Board } from './ui/Board';
import { GameOverPanel } from './ui/GameOverPanel';
import { GameProvider, useGameDispatch, useGameState } from './ui/GameProvider';
import { HamburgerMenu } from './ui/HamburgerMenu';
import { MoveLog } from './ui/MoveLog';
import { PipCount } from './ui/PipCount';
import { PrimaryActions } from './ui/PrimaryActions';
import { ResignDialog } from './ui/ResignDialog';
import { RulesHelp } from './ui/RulesHelp';
import { Scoreboard } from './ui/Scoreboard';
import { SettingsPanel, type SettingsSection } from './ui/SettingsPanel';
import { TurnIndicator } from './ui/TurnIndicator';

/**
 * Root composition.
 *
 * Sprint 11 fit-and-finish (ADR-0014): the right column gained a
 * dedicated `<TurnIndicator />` at the top and a `<HamburgerMenu />`
 * for rarely-used actions. The Roll / Done buttons now live in their
 * own primary-actions strip above the board. See
 * `docs/design/button-panel-refactor.md` for the full layout spec.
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
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('game');
  const [helpOpen, setHelpOpen] = useState(false);
  const [resignOpen, setResignOpen] = useState(false);

  const toggleShowMoves = useCallback(() => setShowMoves((v) => !v), []);
  const openSettings = useCallback(() => {
    setSettingsSection('game');
    setSettingsOpen(true);
  }, []);
  const openStats = useCallback(() => {
    setSettingsSection('stats');
    setSettingsOpen(true);
  }, []);
  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
    // Reset the requested section so a subsequent open from the menu
    // lands on the default 'game' section unless explicitly retargeted.
    setSettingsSection('game');
  }, []);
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
        Sprint 11 layout: the stage now has THREE rows — heading,
        primary-actions strip + hamburger anchor, then board + side
        column. The board column gets the strip; the right column
        gets the hamburger icon (top-right).
      */}
      <div className="gammon-stage">
        <div className="gammon-stage-inner">
          <h1 className="gammon-heading">Gammon</h1>
          <div className="gammon-primary-actions">
            <PrimaryActions />
          </div>
          <div className="gammon-side-top">
            <HamburgerMenu
              showMoves={showMoves}
              onToggleShowMoves={toggleShowMoves}
              onOpenSettings={openSettings}
              onOpenStats={openStats}
              onOpenHelp={openHelp}
              onResign={openResign}
            />
          </div>
          <div className="gammon-board-area">
            <Board showMoves={showMoves} />
          </div>
          <div className="gammon-side">
            <TurnIndicator />
            <Scoreboard />
            <PipCount />
            <MoveLog />
          </div>
        </div>
      </div>
      <GameOverPanel />
      <SettingsPanel open={settingsOpen} onClose={closeSettings} defaultSection={settingsSection} />
      <RulesHelp open={helpOpen} onClose={closeHelp} />
      <ResignDialog open={resignOpen} onConfirm={confirmResign} onCancel={closeResign} />
    </main>
  );
}
