import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from '../../src/App';

describe('App shell — Sprint 8 wiring', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    window.localStorage.clear();
  });

  it('renders the around-the-board UI: scoreboard, pip count, controls, board, move log', () => {
    render(<App />);
    expect(screen.getByTestId('scoreboard')).toBeInTheDocument();
    expect(screen.getByTestId('pip-count')).toBeInTheDocument();
    expect(screen.getByTestId('controls')).toBeInTheDocument();
    expect(screen.getByTestId('board-svg')).toBeInTheDocument();
    expect(screen.getByTestId('move-log')).toBeInTheDocument();
  });

  it('Settings button opens the settings panel', () => {
    render(<App />);
    expect(screen.queryByTestId('settings-panel')).toBeNull();
    fireEvent.click(screen.getByTestId('settings-button'));
    expect(screen.getByTestId('settings-panel')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('settings-close-button'));
    expect(screen.queryByTestId('settings-panel')).toBeNull();
  });

  it('Help button opens the rules-help modal', () => {
    render(<App />);
    expect(screen.queryByTestId('rules-help')).toBeNull();
    fireEvent.click(screen.getByTestId('help-button'));
    expect(screen.getByTestId('rules-help')).toBeInTheDocument();
  });

  it('Resign button opens the confirmation dialog and confirming dispatches Resign', () => {
    render(<App />);
    expect(screen.queryByTestId('resign-dialog')).toBeNull();
    fireEvent.click(screen.getByTestId('resign-button'));
    expect(screen.getByTestId('resign-dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('resign-confirm-button'));
    // Resign closes the dialog and shows the game-over panel.
    expect(screen.queryByTestId('resign-dialog')).toBeNull();
    expect(screen.getByTestId('game-over-panel')).toBeInTheDocument();
  });

  it('Resign button is disabled once the game is over', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('resign-button'));
    fireEvent.click(screen.getByTestId('resign-confirm-button'));
    // After resign the button should be disabled.
    expect(screen.getByTestId('resign-button')).toBeDisabled();
  });

  it('toggling Pip Count visibility hides the pip count', () => {
    render(<App />);
    expect(screen.getByTestId('pip-count')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('settings-button'));
    fireEvent.click(screen.getByTestId('settings-pip-count'));
    expect(screen.queryByTestId('pip-count')).toBeNull();
  });

  it('toggling Move Log visibility hides the move log', () => {
    render(<App />);
    expect(screen.getByTestId('move-log')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('settings-button'));
    fireEvent.click(screen.getByTestId('settings-move-log'));
    expect(screen.queryByTestId('move-log')).toBeNull();
  });
});
