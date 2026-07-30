import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { clearSavedGame } from './state/persistence';
import './styles.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root not found');
}

// "Reset saved game" escape hatch for the error boundary: clear the
// persisted blob so a crash-on-load caused by a bad save can be
// recovered from. Guarded because `localStorage` may be unavailable
// (private-mode quirks, disabled storage).
const resetSavedGame = (): void => {
  const ls = (globalThis as { localStorage?: Storage }).localStorage;
  if (ls) clearSavedGame(ls);
};

createRoot(rootElement).render(
  <StrictMode>
    <ErrorBoundary onResetSave={resetSavedGame}>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
