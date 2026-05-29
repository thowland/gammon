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

describe('App shell — ADR-0016 layout refactor', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    window.localStorage.clear();
  });

  it('renders the header chrome: scoreboard, pip count, primary actions, turn indicator, status, hamburger; board below', () => {
    render(<App />);
    expect(screen.getByTestId('gammon-header')).toBeInTheDocument();
    expect(screen.getByTestId('scoreboard')).toBeInTheDocument();
    expect(screen.getByTestId('pip-count')).toBeInTheDocument();
    expect(screen.getByTestId('primary-actions')).toBeInTheDocument();
    expect(screen.getByTestId('turn-indicator')).toBeInTheDocument();
    expect(screen.getByTestId('status-message')).toBeInTheDocument();
    expect(screen.getByTestId('hamburger-button')).toBeInTheDocument();
    expect(screen.getByTestId('board-svg')).toBeInTheDocument();
    // Move log is in a modal now — it's not in the DOM until opened.
    expect(screen.queryByTestId('move-log')).toBeNull();
    expect(screen.queryByTestId('move-log-dialog')).toBeNull();
  });

  it('hamburger > Move log opens the move-log modal', () => {
    render(<App />);
    openMenu();
    fireEvent.click(screen.getByTestId('move-log-button'));
    expect(screen.getByTestId('move-log-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('move-log')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('move-log-dialog-close-button'));
    expect(screen.queryByTestId('move-log-dialog')).toBeNull();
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

  it('hamburger > Stats item is gone; Stats lives inside Settings only', () => {
    render(<App />);
    openMenu();
    expect(screen.queryByTestId('stats-button')).toBeNull();
    // Settings still renders the stats section when opened.
    fireEvent.click(screen.getByTestId('settings-button'));
    expect(screen.getByTestId('settings-panel')).toBeInTheDocument();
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

  it('toggling Move Log visibility hides the move log inside the modal', () => {
    render(<App />);
    // Open the move log modal — log is visible by default.
    openMenu();
    fireEvent.click(screen.getByTestId('move-log-button'));
    expect(screen.getByTestId('move-log')).toBeInTheDocument();
    // Toggle the setting off via Settings; the inner <MoveLog />
    // returns null when the setting is off, even when the modal is open.
    fireEvent.click(screen.getByTestId('move-log-dialog-close-button'));
    openMenu();
    fireEvent.click(screen.getByTestId('settings-button'));
    fireEvent.click(screen.getByTestId('settings-move-log'));
    fireEvent.click(screen.getByTestId('settings-close-button'));
    openMenu();
    fireEvent.click(screen.getByTestId('move-log-button'));
    expect(screen.getByTestId('move-log-dialog')).toBeInTheDocument();
    expect(screen.queryByTestId('move-log')).toBeNull();
  });
});
