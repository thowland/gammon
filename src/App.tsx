import type { ReactElement } from 'react';
import { Hello } from './ui/Hello';

export function App(): ReactElement {
  return (
    <main>
      <Hello name="Gammon" />
      <p>A web-based, single-player backgammon game. Sprint 1 scaffold.</p>
    </main>
  );
}
