import type { ReactElement } from 'react';
import { Board } from './ui/Board';
import { Controls } from './ui/Controls';
import { GameOverPanel } from './ui/GameOverPanel';
import { GameProvider } from './ui/GameProvider';

export function App(): ReactElement {
  return (
    <GameProvider>
      <main className="app">
        <h1>Gammon</h1>
        <Controls />
        <Board />
        <GameOverPanel />
      </main>
    </GameProvider>
  );
}
