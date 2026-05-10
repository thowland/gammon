import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from '../../src/App';

/**
 * App shell — Sprint 11 fit-and-finish (ADR-0014).
 *
 * The around-the-board UI was restructured: Roll/Done now sit in a
 * primary-actions strip above the board, and the secondary actions
 * (Settings, Help, Resign, Show Moves, Undo, Reset, New match,
 * Stats) moved into a hamburger menu opened from the right column.
 * The old `controls` test surface is gone — assertions now target
 * `primary-actions`, `turn-indicator`, and `hamburger-menu`.
 */

function openMenu(): void {
  fireEvent.click(screen.getByTestId('hamburger-button'));
}

describe('App shell — Sprint 11 wiring', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    window.localStorage.clear();
  });

  it('renders the around-the-board UI: scoreboard, pip count, primary actions, turn indicator, board, move log, hamburger', () => {
    render(<App />);
    expect(screen.getByTestId('scoreboard')).toBeInTheDocument();
    expect(screen.getByTestId('pip-count')).toBeInTheDocument();
    expect(screen.getByTestId('primary-actions')).toBeInTheDocument();
    expect(screen.getByTestId('turn-indicator')).toBeInTheDocument();
    expect(screen.getByTestId('board-svg')).toBeInTheDocument();
    expect(screen.getByTestId('move-log')).toBeInTheDocument();
    expect(screen.getByTestId('hamburger-button')).toBeInTheDocument();
  });

  it('hamburger > Settings opens the settings panel', () => {
    render(<App />);
    expect(screen.queryByTestId('settings-panel')).toBeNull();
    openMenu();
    fireEvent.click(screen.getByTestId('settings-button'));
    expect(screen.getByTestId('settings-panel')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('settings-close-button'));
    expect(screen.queryByTestId('settings-panel')).toBeNull();
  });

  it('hamburger > Stats opens the settings panel deep-linked to stats', () => {
    render(<App />);
    openMenu();
    fireEvent.click(screen.getByTestId('stats-button'));
    expect(screen.getByTestId('settings-panel')).toBeInTheDocument();
    // The stats section is rendered inside the panel.
    expect(screen.getByTestId('settings-stats-list')).toBeInTheDocument();
  });

  it('hamburger > Rules help opens the rules-help modal', () => {
    render(<App />);
    expect(screen.queryByTestId('rules-help')).toBeNull();
    openMenu();
    fireEvent.click(screen.getByTestId('help-button'));
    expect(screen.getByTestId('rules-help')).toBeInTheDocument();
  });

  it('hamburger > Resign opens the confirmation dialog and confirming dispatches Resign', () => {
    render(<App />);
    expect(screen.queryByTestId('resign-dialog')).toBeNull();
    openMenu();
    fireEvent.click(screen.getByTestId('resign-button'));
    expect(screen.getByTestId('resign-dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('resign-confirm-button'));
    // Resign closes the dialog and shows the game-over panel.
    expect(screen.queryByTestId('resign-dialog')).toBeNull();
    expect(screen.getByTestId('game-over-panel')).toBeInTheDocument();
  });

  it('Resign menu item is disabled once the game is over', () => {
    render(<App />);
    openMenu();
    fireEvent.click(screen.getByTestId('resign-button'));
    fireEvent.click(screen.getByTestId('resign-confirm-button'));
    // After resign, reopen the menu and check the item is disabled.
    openMenu();
    expect(screen.getByTestId('resign-button')).toBeDisabled();
  });

  it('toggling Pip Count visibility hides the pip count', () => {
    render(<App />);
    expect(screen.getByTestId('pip-count')).toBeInTheDocument();
    openMenu();
    fireEvent.click(screen.getByTestId('settings-button'));
    fireEvent.click(screen.getByTestId('settings-pip-count'));
    expect(screen.queryByTestId('pip-count')).toBeNull();
  });

  it('toggling Move Log visibility hides the move log', () => {
    render(<App />);
    expect(screen.getByTestId('move-log')).toBeInTheDocument();
    openMenu();
    fireEvent.click(screen.getByTestId('settings-button'));
    fireEvent.click(screen.getByTestId('settings-move-log'));
    expect(screen.queryByTestId('move-log')).toBeNull();
  });
});
