import type { ReactElement } from 'react';
import { Board } from './ui/Board';
import { Controls } from './ui/Controls';
import { GameOverPanel } from './ui/GameOverPanel';
import { GameProvider } from './ui/GameProvider';
import { Scoreboard } from './ui/Scoreboard';

export function App(): ReactElement {
  return (
    <GameProvider>
      <main className="app">
        <h1>Gammon</h1>
        <Scoreboard />
        <Controls />
        <Board />
        <GameOverPanel />
      </main>
    </GameProvider>
  );
}
